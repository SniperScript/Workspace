const { spawn, execFileSync } = require('child_process');
const localtunnel = require('localtunnel');

function hasBinary(name) {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    execFileSync(cmd, [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function verifyUrlReachable(baseUrl, retries = 4) {
  const clean = baseUrl.replace(/\/$/, '');
  for (let i = 0; i < retries; i += 1) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      const res = await fetch(`${clean}/api/health`, {
        headers: { 'bypass-tunnel-reminder': 'true' },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) return true;
    } catch {
      // retry after short delay
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
  return false;
}

class TunnelManager {
  constructor() {
    this.ltInstance = null;
    this.proc = null;
    this.state = {
      status: 'stopped', // stopped | starting | running | error
      publicUrl: '',
      provider: '',
      verified: false,
      error: '',
    };
  }

  getState() {
    return { ...this.state };
  }

  stop() {
    if (this.ltInstance) {
      try {
        this.ltInstance.close();
      } catch {
        // ignore
      }
      this.ltInstance = null;
    }
    if (this.proc) {
      try {
        this.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.proc = null;
    }
    this.state = { status: 'stopped', publicUrl: '', provider: '', verified: false, error: '' };
    return this.getState();
  }

  async start(port, onUpdate, preferredProvider = 'auto') {
    if (this.state.status === 'running' && this.state.publicUrl) {
      return this.getState();
    }
    this.stop();

    const notify = () => {
      if (onUpdate) onUpdate(this.getState());
    };

    const order =
      preferredProvider === 'cloudflared'
        ? ['cloudflared', 'localtunnel', 'localhost.run']
        : preferredProvider === 'localhost.run'
          ? ['localhost.run', 'localtunnel']
          : ['localtunnel', 'cloudflared', 'localhost.run'];

    let lastError = 'Could not open a public tunnel.';

    for (const provider of order) {
      if (provider === 'localtunnel') {
        this.state = { status: 'starting', publicUrl: '', provider: 'localtunnel', verified: false, error: '' };
        notify();
        try {
          const tunnel = await localtunnel({ port });
          this.ltInstance = tunnel;
          tunnel.on('close', () => {
            if (this.ltInstance === tunnel) {
              this.ltInstance = null;
              this.state = { status: 'stopped', publicUrl: '', provider: '', verified: false, error: '' };
              notify();
            }
          });
          tunnel.on('error', (err) => {
            lastError = String(err.message || err);
          });

          const ok = await verifyUrlReachable(tunnel.url, 3);
          if (ok) {
            this.state = {
              status: 'running',
              publicUrl: tunnel.url,
              provider: 'localtunnel',
              verified: true,
              error: '',
            };
            notify();
            return this.getState();
          }
          lastError = `localtunnel opened ${tunnel.url} but health verification failed.`;
          this.stop();
        } catch (err) {
          lastError = `localtunnel error: ${err.message || err}`;
          this.stop();
        }
      } else if (provider === 'cloudflared' && hasBinary('cloudflared')) {
        const res = await this._startSpawnTunnel(
          'cloudflared',
          'cloudflared',
          ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate'],
          /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
          notify,
        );
        if (res.ok) return this.getState();
        lastError = res.error;
      } else if (provider === 'localhost.run' && hasBinary('ssh')) {
        // Strict regex: only match *.lhr.life (supports *.app.lhr.life), never admin.localhost.run
        const res = await this._startSpawnTunnel(
          'localhost.run',
          'ssh',
          [
            '-o',
            'StrictHostKeyChecking=no',
            '-o',
            'UserKnownHostsFile=/dev/null',
            '-o',
            'ServerAliveInterval=30',
            '-o',
            'ExitOnForwardFailure=yes',
            '-R',
            `80:127.0.0.1:${port}`,
            'nokey@localhost.run',
          ],
          /https:\/\/[a-z0-9.-]+\.lhr\.life/i,
          notify,
        );
        if (res.ok) return this.getState();
        lastError = res.error;
      }
    }

    this.state = {
      status: 'error',
      publicUrl: '',
      provider: '',
      verified: false,
      error: lastError,
    };
    notify();
    return this.getState();
  }

  _startSpawnTunnel(providerName, bin, args, urlRegex, notify) {
    this.state = { status: 'starting', publicUrl: '', provider: providerName, verified: false, error: '' };
    notify();

    return new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };

      const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.proc = proc;

      const timeout = setTimeout(() => {
        this.stop();
        done({ ok: false, error: `${providerName} timed out.` });
      }, 15000);

      let foundUrl = '';
      const onChunk = async (buf) => {
        if (foundUrl) return;
        const match = String(buf).match(urlRegex);
        if (match) {
          foundUrl = match[0];
          clearTimeout(timeout);
          const reachable = await verifyUrlReachable(foundUrl, 4);
          if (reachable) {
            this.state = {
              status: 'running',
              publicUrl: foundUrl,
              provider: providerName,
              verified: true,
              error: '',
            };
            notify();
            done({ ok: true });
          } else {
            this.stop();
            done({
              ok: false,
              error: `${providerName} (${foundUrl}) is unreachable from your network (DNS blocked/timeout).`,
            });
          }
        }
      };

      proc.stdout.on('data', onChunk);
      proc.stderr.on('data', onChunk);
      proc.on('error', (err) => {
        clearTimeout(timeout);
        this.stop();
        done({ ok: false, error: String(err.message || err) });
      });
      proc.on('exit', (code) => {
        clearTimeout(timeout);
        if (this.proc === proc) this.proc = null;
        if (!settled) {
          done({ ok: false, error: `${providerName} exited (code ${code ?? 'unknown'}).` });
        } else if (this.state.status === 'running') {
          this.state = { status: 'stopped', publicUrl: '', provider: '', verified: false, error: '' };
          notify();
        }
      });
    });
  }
}

module.exports = { TunnelManager };
