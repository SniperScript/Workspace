const { spawn, execFileSync } = require('child_process');

function hasBinary(name) {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    execFileSync(cmd, [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

class TunnelManager {
  constructor() {
    this.proc = null;
    this.state = {
      status: 'stopped', // stopped | starting | running | error
      publicUrl: '',
      provider: '',
      error: '',
    };
  }

  getState() {
    return { ...this.state };
  }

  stop() {
    if (this.proc) {
      try {
        this.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.proc = null;
    }
    this.state = { status: 'stopped', publicUrl: '', provider: '', error: '' };
    return this.getState();
  }

  start(port, onUpdate) {
    if (this.proc && this.state.status === 'running' && this.state.publicUrl) {
      return Promise.resolve(this.getState());
    }
    this.stop();

    const useCloudflared = hasBinary('cloudflared');
    const useSsh = hasBinary('ssh');

    if (!useCloudflared && !useSsh) {
      this.state = {
        status: 'error',
        publicUrl: '',
        provider: '',
        error: 'Neither cloudflared nor ssh is available on this machine to open a public tunnel.',
      };
      if (onUpdate) onUpdate(this.getState());
      return Promise.resolve(this.getState());
    }

    this.state = {
      status: 'starting',
      publicUrl: '',
      provider: useCloudflared ? 'cloudflared' : 'localhost.run (ssh)',
      error: '',
    };
    if (onUpdate) onUpdate(this.getState());

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve(this.getState());
        }
      };

      const timeout = setTimeout(() => {
        if (this.state.status === 'starting') {
          this.state = {
            ...this.state,
            status: 'error',
            error: 'Timed out waiting for public tunnel URL. Check internet connection or try again.',
          };
          this.stop();
          this.state.status = 'error';
          this.state.error = 'Timed out opening public tunnel.';
          if (onUpdate) onUpdate(this.getState());
          finish();
        }
      }, 20000);

      const bin = useCloudflared ? 'cloudflared' : 'ssh';
      const args = useCloudflared
        ? ['tunnel', '--url', `http://127.0.0.1:${port}`, '--no-autoupdate']
        : [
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
          ];

      const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      this.proc = proc;

      const urlRegex = useCloudflared
        ? /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i
        : /https:\/\/[a-z0-9-]+\.(?:lhr\.life|localhost\.run)/i;

      const handleChunk = (buf) => {
        const text = String(buf);
        const match = text.match(urlRegex);
        if (match && !this.state.publicUrl) {
          clearTimeout(timeout);
          this.state = {
            status: 'running',
            publicUrl: match[0],
            provider: useCloudflared ? 'cloudflared' : 'localhost.run',
            error: '',
          };
          if (onUpdate) onUpdate(this.getState());
          finish();
        }
      };

      proc.stdout.on('data', handleChunk);
      proc.stderr.on('data', handleChunk);

      proc.on('error', (err) => {
        clearTimeout(timeout);
        this.proc = null;
        this.state = { status: 'error', publicUrl: '', provider: '', error: String(err.message || err) };
        if (onUpdate) onUpdate(this.getState());
        finish();
      });

      proc.on('exit', (code) => {
        clearTimeout(timeout);
        if (this.proc === proc) this.proc = null;
        if (this.state.status === 'starting') {
          this.state = {
            status: 'error',
            publicUrl: '',
            provider: '',
            error: `Tunnel process exited (code ${code ?? 'unknown'}).`,
          };
          if (onUpdate) onUpdate(this.getState());
          finish();
        } else if (this.state.status === 'running') {
          this.state = { status: 'stopped', publicUrl: '', provider: '', error: '' };
          if (onUpdate) onUpdate(this.getState());
        }
      });
    });
  }
}

module.exports = { TunnelManager };
