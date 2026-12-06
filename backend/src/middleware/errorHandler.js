function errorHandler(error, _request, response, _next) {
  const status =
    Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;
  const message = status < 500 ? error.message : 'An unexpected server error occurred';
  if (status >= 500) console.error(error.message);
  response.status(status).json({
    success: false,
    error: { code: error.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR'), message },
  });
}

module.exports = errorHandler;
