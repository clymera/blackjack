const ws = require('ws');

class TableManager {
  constructor(table) {
    this._table = table;
    this._socketToSeat = new Map();
    this._seatToSocket = new Map();
  }

  addConnection(socket, seat) {
    this._socketToSeat.set(socket, seat);
    this._seatToSocket.set(seat, socket);
  }

  removeConnection(socket) {
    const seat = this._socketToSeat.get(socket);
    if (seat !== undefined) this._seatToSocket.delete(seat);
    this._socketToSeat.delete(socket);
  }

  getSeat(socket) {
    return this._socketToSeat.get(socket) ?? null;
  }

  getSocket(seat) {
    return this._seatToSocket.get(seat) ?? null;
  }

  get table() {
    return this._table;
  }

  size() {
    return this._socketToSeat.size;
  }

  broadcast(event, payload) {
    const msg = JSON.stringify({ type: 'EVENT', event, payload });
    for (const [, socket] of this._seatToSocket) {
      if (socket.readyState === ws.WebSocket.OPEN) socket.send(msg);
    }
  }

  broadcastExcept(exceptSocket, event, payload) {
    const msg = JSON.stringify({ type: 'EVENT', event, payload });
    for (const [, socket] of this._seatToSocket) {
      if (socket !== exceptSocket && socket.readyState === ws.WebSocket.OPEN) {
        socket.send(msg);
      }
    }
  }

  send(socket, event, payload) {
    if (socket.readyState === ws.WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'EVENT', event, payload }));
    }
  }

  sendError(socket, message) {
    this.send(socket, 'ERROR', { message });
  }
}

module.exports = { TableManager };
