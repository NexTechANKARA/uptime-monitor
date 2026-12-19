const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '1d' });

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) throw new AppError('Email already registered', 409);

  const user = await User.create({ name, email, password });
  res.status(201).json({ token: signToken(user.id), user: { id: user.id, name, email: user.email } });
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  // Same message for both cases so attackers can't tell which emails exist
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password', 401);
  }
  res.json({ token: signToken(user.id), user: { id: user.id, name: user.name, email: user.email } });
};
