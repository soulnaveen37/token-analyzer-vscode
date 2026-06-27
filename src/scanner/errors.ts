export class ScannerError extends Error {
  constructor(message: string, public readonly originalError?: unknown) {
    super(message);
    this.name = 'ScannerError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class InvalidDirectoryError extends ScannerError {
  constructor(path: string, originalError?: unknown) {
    super(`The workspace path is invalid or does not exist: ${path}`, originalError);
    this.name = 'InvalidDirectoryError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AccessDeniedError extends ScannerError {
  constructor(path: string, originalError?: unknown) {
    super(`Permission denied to access workspace path: ${path}`, originalError);
    this.name = 'AccessDeniedError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
