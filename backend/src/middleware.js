const jwt = require("jsonwebtoken");
const { ZodError } = require("zod");
const config = require("./config");
const db = require("./db");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function asyncHandler(handler) {
  return function (req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    throw new HttpError(401, "Please sign in.");
  }
  const token = header.slice("Bearer ".length);

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch (error) {
    throw new HttpError(401, "Your session has expired. Please sign in again.");
  }

  const user = await db("users").where({ id: payload.sub }).first();
  if (!user) {
    throw new HttpError(401, "Account not found.");
  }

  req.user = user;
  next();
});

function requireRole(...roles) {
  return function (req, res, next) {
    if (!roles.includes(req.user.role)) {
      next(new HttpError(403, "You don't have permission to do that."));
      return;
    }
    next();
  };
}

function validate(schema, where = "body") {
  return function (req, res, next) {
    try {
      req[where] = schema.parse(req[where]);
      next();
    } catch (error) {
      next(error);
    }
  };
}

function notFound(req, res, next) {
  next(new HttpError(404, "Not found."));
}

function errorHandler(error, req, res, next) {
  if (error instanceof ZodError) {
    const fields = error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    res.status(400).json({ error: "Some details are missing or invalid.", fields });
    return;
  }

  const message = error.message || "";
  const isDuplicate = /UNIQUE|unique constraint|duplicate key/i.test(message);
  if (isDuplicate) {
    res.status(409).json({ error: "That record already exists." });
    return;
  }

  const status = error.status || 500;
  if (status === 500) {
    console.error(error);
    res.status(500).json({ error: "Something went wrong on the server." });
    return;
  }

  res.status(status).json({ error: message });
}

module.exports = {
  HttpError,
  asyncHandler,
  requireAuth,
  requireRole,
  validate,
  notFound,
  errorHandler,
};
