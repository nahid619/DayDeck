// lib/httpError.js

/** Throw anywhere inside a handler (even in a transaction) to answer with this status. */
export class HttpError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
