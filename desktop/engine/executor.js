const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const { createTwoFilesPatch } = require('diff');

const IGNORED_DIRS = new Set([
  '.git',
  '.venv',
  'node_modules',
  '__pycache__',
  '.pytest_cache',
  '.workspace-worktrees',
  'dist',
  'dist-linux',
  '.next',
]);

const READ_TOOLS = new Set(['list_files', 'read_file', 'search_code', 'git_status', 'git_diff']);

function runGit(cwd, args) {
  try {
    const out = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      timeout: 25000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, output: out.trim() };
  } catch (err) {
    const stdout = err.stdout ? String(err.stdout) : '';
    const stderr = err.stderr ? String(err.stderr) : err.message;
    return { ok: false, output: `${stdout}\n${stderr}`.trim() };
  }
}

function isGitRepoWithCommits(dir) {
  return runGit(dir, ['rev-parse', '--verify', 'HEAD']).ok;
}

function getActiveBranch(dir) {
  const res = runGit(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  return res.ok && res.output ? res.output : 'main';
}

function resolveWorkdir(folderPath, branchName) {
  const root = path.resolve(folderPath);
  if (!branchName || !isGitRepoWithCommits(root)) return root;

  const current = getActiveBranch(root);
  if (current === branchName) return root;

  const safeName = branchName.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const wtRoot = path.join(root, '.workspace-worktrees');
  const wtPath = path.join(wtRoot, safeName);
  if (fs.existsSync(path.join(wtPath, '.git'))) return wtPath;

  fs.mkdirSync(wtRoot, { recursive: true });
  const branchExists = runGit(root, ['show-ref', '--verify', `refs/heads/${branchName}`]).ok;
  const res = branchExists
    ? runGit(root, ['worktree', 'add', wtPath, branchName])
    : runGit(root, ['worktree', 'add', '-b', branchName, wtPath]);

  return res.ok && fs.existsSync(wtPath) ? wtPath : root;
}

function jailPath(baseDir, relPath) {
  const base = path.resolve(baseDir);
  const candidate = path.resolve(base, relPath || '.');
  if (candidate !== base && !candidate.startsWith(`${base}${path.sep}`)) {
    throw new Error(`Blocked by Workspace Jail: "${relPath}" escapes "${base}".`);
  }
  return candidate;
}

function needsApproval(toolName, triggeredByUserId, ownerUserId) {
  if (READ_TOOLS.has(toolName)) return false;
  // Write / shell / git push ALWAYS require the PC owner's explicit approval
  if (triggeredByUserId && ownerUserId && triggeredByUserId !== ownerUserId) return true;
  return true;
}

function buildPreview(folderPath, branchName, toolName, toolArgs = {}) {
  const cwd = resolveWorkdir(folderPath, branchName);
  if (toolName === 'write_file') {
    const rel = String(toolArgs.path || '');
    const content = String(toolArgs.content || '');
    const target = jailPath(cwd, rel);
    const oldContent = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    return createTwoFilesPatch(`a/${rel}`, `b/${rel}`, oldContent, content, '', '');
  }
  if (toolName === 'run_command') {
    return `$ cd ${cwd}\n$ ${toolArgs.command || ''}`;
  }
  if (toolName === 'git_commit_push') {
    const st = runGit(cwd, ['status', '--short']);
    return `Branch: ${getActiveBranch(cwd)}\nCommit: ${toolArgs.message || ''}\n\n${st.output || '(clean)'}`;
  }
  return JSON.stringify(toolArgs, null, 2);
}

function executeTool(folderPath, branchName, toolName, toolArgs = {}) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return {
      ok: false,
      output: 'No project folder is linked to this chat yet. Click the folder icon in the top bar to pick one.',
    };
  }
  const cwd = resolveWorkdir(folderPath, branchName);
  const activeBranch = getActiveBranch(cwd);

  try {
    if (toolName === 'list_files') {
      const target = jailPath(cwd, toolArgs.path || '.');
      if (!fs.existsSync(target)) {
        return { ok: false, output: `Path not found: ${toolArgs.path}`, activeBranch };
      }
      const entries = [];
      const walk = (dir, depth) => {
        if (depth > 3 || entries.length >= 150) return;
        for (const item of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (IGNORED_DIRS.has(item.name)) continue;
          const full = path.join(dir, item.name);
          const rel = path.relative(cwd, full);
          if (item.isDirectory()) {
            walk(full, depth + 1);
          } else {
            entries.push(rel);
            if (entries.length >= 150) return;
          }
        }
      };
      walk(target, 0);
      return { ok: true, output: entries.join('\n') || '(empty folder)', activeBranch };
    }

    if (toolName === 'read_file') {
      const rel = String(toolArgs.path || '');
      const target = jailPath(cwd, rel);
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        return { ok: false, output: `File not found: ${rel}`, activeBranch };
      }
      const lines = fs.readFileSync(target, 'utf8').split(/\r?\n/);
      const start = Math.max(1, Number(toolArgs.start_line) || 1);
      const end = Math.min(lines.length, Number(toolArgs.end_line) || Math.min(lines.length, start + 299));
      const numbered = [];
      for (let i = start; i <= end; i += 1) {
        numbered.push(`${i}: ${lines[i - 1]}`);
      }
      return { ok: true, output: numbered.join('\n') || '(empty file)', activeBranch };
    }

    if (toolName === 'search_code') {
      const q = String(toolArgs.query || '').trim().toLowerCase();
      if (!q) return { ok: false, output: 'Empty search query.', activeBranch };
      const hits = [];
      const walk = (dir) => {
        if (hits.length >= 50) return;
        for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
          if (IGNORED_DIRS.has(item.name)) continue;
          const full = path.join(dir, item.name);
          if (item.isDirectory()) {
            walk(full);
          } else {
            const stat = fs.statSync(full);
            if (stat.size > 400_000) continue;
            const text = fs.readFileSync(full, 'utf8');
            const lines = text.split(/\r?\n/);
            for (let i = 0; i < lines.length; i += 1) {
              if (lines[i].toLowerCase().includes(q)) {
                hits.push(`${path.relative(cwd, full)}:${i + 1}: ${lines[i].trim().slice(0, 140)}`);
                if (hits.length >= 50) return;
              }
            }
          }
        }
      };
      walk(cwd);
      return { ok: true, output: hits.join('\n') || `No matches for "${toolArgs.query}".`, activeBranch };
    }

    if (toolName === 'write_file') {
      const rel = String(toolArgs.path || '');
      const content = String(toolArgs.content || '');
      const target = jailPath(cwd, rel);
      const oldContent = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
      const diff = createTwoFilesPatch(`a/${rel}`, `b/${rel}`, oldContent, content, '', '');
      return {
        ok: true,
        output: `Saved ${rel} (${content.length} bytes).`,
        diff,
        activeBranch,
      };
    }

    if (toolName === 'run_command') {
      const cmd = String(toolArgs.command || '').trim();
      if (!cmd) return { ok: false, output: 'Empty command.', activeBranch };
      try {
        const out = execSync(cmd, {
          cwd,
          encoding: 'utf8',
          timeout: 60000,
          maxBuffer: 2 * 1024 * 1024,
        });
        return { ok: true, output: `[exit 0]\n${out.trim()}`.trim(), activeBranch };
      } catch (err) {
        const code = err.status ?? 1;
        const combined = `${err.stdout || ''}\n${err.stderr || err.message || ''}`.trim();
        return { ok: false, output: `[exit ${code}]\n${combined}`, activeBranch };
      }
    }

    if (toolName === 'git_status') {
      const res = runGit(cwd, ['status', '--short', '--branch']);
      return { ok: res.ok, output: res.output || 'Not a git repository.', activeBranch };
    }

    if (toolName === 'git_diff') {
      const res = runGit(cwd, ['diff']);
      return {
        ok: res.ok,
        output: res.output || '(no uncommitted changes)',
        diff: res.output || null,
        activeBranch,
      };
    }

    if (toolName === 'git_commit_push') {
      if (!isGitRepoWithCommits(cwd)) {
        return { ok: false, output: 'Folder is not an initialized git repository yet.', activeBranch };
      }
      const msg = String(toolArgs.message || 'Workspace AI update').trim();
      runGit(cwd, ['add', '-A']);
      const commitRes = runGit(cwd, ['commit', '-m', msg]);
      const remoteRes = runGit(cwd, ['remote', 'get-url', 'origin']);
      if (remoteRes.ok && remoteRes.output) {
        const pushRes = runGit(cwd, ['push', '-u', 'origin', activeBranch]);
        return {
          ok: pushRes.ok,
          output: `Commit: ${commitRes.output}\nPush: ${pushRes.output}`,
          activeBranch,
        };
      }
      return {
        ok: commitRes.ok || commitRes.output.toLowerCase().includes('nothing to commit'),
        output: `Committed locally on ${activeBranch} (no origin remote configured).\n${commitRes.output}`,
        activeBranch,
      };
    }

    return { ok: false, output: `Unknown tool: ${toolName}`, activeBranch };
  } catch (err) {
    return { ok: false, output: String(err.message || err), activeBranch };
  }
}

function safeSyncBranch(folderPath, branchName, stashIfDirty = false) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { ok: false, dirty: false, message: 'No folder linked.' };
  }
  const cwd = resolveWorkdir(folderPath, branchName);
  if (!isGitRepoWithCommits(cwd)) {
    return { ok: false, dirty: false, message: 'Linked folder is not a git repo yet.' };
  }
  const st = runGit(cwd, ['status', '--porcelain']);
  const dirty = Boolean(st.output);
  if (dirty && !stashIfDirty) {
    return {
      ok: false,
      dirty: true,
      message: 'Uncommitted edits detected — skipped auto-pull to protect your files.',
    };
  }
  if (dirty && stashIfDirty) {
    runGit(cwd, ['stash', 'push', '-u', '-m', 'workspace-auto-stash']);
  }
  const remote = runGit(cwd, ['remote', 'get-url', 'origin']);
  if (!remote.ok) {
    return { ok: true, dirty: false, message: `Branch ${getActiveBranch(cwd)} is clean (local-only repo).` };
  }
  const pull = runGit(cwd, ['pull', '--ff-only', 'origin', getActiveBranch(cwd)]);
  return { ok: pull.ok, dirty: false, message: pull.output || 'Synced cleanly.' };
}

function listFileTree(folderPath, branchName, maxDepth = 4) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { ok: false, root: '', branch: '', entries: [], error: 'No folder linked.' };
  }
  const cwd = resolveWorkdir(folderPath, branchName);
  const branch = getActiveBranch(cwd);

  let count = 0;
  const MAX_ITEMS = 400;

  const walk = (dir, depth) => {
    if (depth > maxDepth || count >= MAX_ITEMS) return [];
    let dirents = [];
    try {
      dirents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    dirents.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const nodes = [];
    for (const item of dirents) {
      if (IGNORED_DIRS.has(item.name)) continue;
      if (count >= MAX_ITEMS) break;
      const full = path.join(dir, item.name);
      const rel = path.relative(cwd, full).split(path.sep).join('/');
      count += 1;
      if (item.isDirectory()) {
        nodes.push({
          name: item.name,
          path: rel,
          type: 'dir',
          children: walk(full, depth + 1),
        });
      } else {
        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {
          // ignore
        }
        nodes.push({
          name: item.name,
          path: rel,
          type: 'file',
          size,
        });
      }
    }
    return nodes;
  };

  return {
    ok: true,
    root: cwd,
    branch,
    entries: walk(cwd, 0),
  };
}

function readFileRaw(folderPath, branchName, relPath) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { ok: false, error: 'No folder linked.' };
  }
  const cwd = resolveWorkdir(folderPath, branchName);
  const target = jailPath(cwd, relPath);
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return { ok: false, error: `File not found: ${relPath}` };
  }
  const stat = fs.statSync(target);
  if (stat.size > 1024 * 1024) {
    return { ok: false, error: `File is too large to edit inline (${Math.round(stat.size / 1024)} KB).` };
  }
  const buf = fs.readFileSync(target);
  // Check for binary NUL bytes
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  if (sample.includes(0)) {
    return { ok: false, error: 'Binary file cannot be edited as text.' };
  }
  return {
    ok: true,
    path: relPath,
    content: buf.toString('utf8'),
    size: stat.size,
  };
}

function getGitOverview(folderPath, branchName) {
  if (!folderPath || !fs.existsSync(folderPath)) {
    return { ok: false, isGit: false, branch: '', status: '', diff: '' };
  }
  const cwd = resolveWorkdir(folderPath, branchName);
  const isGit = isGitRepoWithCommits(cwd);
  if (!isGit) {
    return { ok: true, isGit: false, branch: '', status: 'Not a git repository yet.', diff: '' };
  }
  const branch = getActiveBranch(cwd);
  const st = runGit(cwd, ['status', '--short']);
  const df = runGit(cwd, ['diff']);
  return {
    ok: true,
    isGit: true,
    branch,
    status: st.output || '',
    diff: df.output || '',
  };
}

module.exports = {
  READ_TOOLS,
  jailPath,
  resolveWorkdir,
  needsApproval,
  buildPreview,
  executeTool,
  safeSyncBranch,
  getActiveBranch,
  listFileTree,
  readFileRaw,
  getGitOverview,
};
