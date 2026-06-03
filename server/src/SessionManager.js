class SessionManager {
  constructor() {
    this._sessions = new Map();
  }

  add(socket, session) {
    this._sessions.set(socket, session);
  }

  get(socket) {
    return this._sessions.get(socket) || null;
  }

  remove(socket) {
    this._sessions.delete(socket);
  }

  has(socket) {
    return this._sessions.has(socket);
  }

  size() {
    return this._sessions.size;
  }
}

module.exports = { SessionManager };
