// Four arguments tell Express this is the error handler
module.exports = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong';

  if (err.name === 'CastError') { status = 400; message = 'Invalid id'; }
  if (err.name === 'ValidationError') { status = 400; }
  if (err.code === 11000) { status = 409; message = 'Duplicate value'; }
  if (err.type === 'entity.parse.failed') { status = 400; message = 'Malformed JSON body'; }

  if (status === 500) {
    console.error(err); // log the real error, hide details from the client
    message = 'Internal server error';
  }
  res.status(status).json({ message });
};
