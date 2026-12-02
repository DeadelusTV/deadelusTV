'use strict';
// Test preload: an accidental real transport fails before opening a socket.
const blocked = () => { throw new Error('Real network forbidden in local qualification'); };
globalThis.fetch = blocked;
for (const name of ['node:http', 'node:https']) {
  const api = require(name);
  api.request = blocked; api.get = blocked;
}
const net = require('node:net');
net.connect = blocked; net.createConnection = blocked; net.Socket.prototype.connect = blocked;
require('node:tls').connect = blocked;
