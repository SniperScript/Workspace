#!/usr/bin/env node
const path = require('path');
const { EmbeddedWorkspaceHub } = require('./engine/hub');

const port = Number(process.env.WORKSPACE_PORT || 4848);
const hub = new EmbeddedWorkspaceHub({
  port,
  staticDir: path.join(__dirname, 'web'),
});

hub.start().then((boundPort) => {
  console.log(`Workspace running standalone at http://127.0.0.1:${boundPort}`);
});
