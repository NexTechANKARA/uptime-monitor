const router = require('express').Router();
const { body, param, query } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const ctrl = require('../controllers/monitorController');

const idRule = param('id').isMongoId().withMessage('Invalid monitor id');
const urlRule = (chain) => chain
  .isURL({ protocols: ['http', 'https'], require_protocol: true })
    .withMessage('URL must be a public web address with a domain name, like https://example.com (localhost is not allowed)');

router.use(auth);

router.get('/', ctrl.list);

router.post('/', [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 60 }),
  urlRule(body('url').trim()),
  body('intervalMinutes').optional().isInt({ min: 1, max: 60 }).withMessage('Interval must be 1-60 minutes').toInt(),
], validate, ctrl.create);

router.get('/:id', idRule, validate, ctrl.getOne);
router.get('/:id/stats', [
  idRule,
  query('range').optional().isString().isIn(['24h', '7d']).withMessage('range must be 24h or 7d'),
], validate, ctrl.stats);

router.patch('/:id', [
  idRule,
  body('name').optional().trim().notEmpty().isLength({ max: 60 }),
  urlRule(body('url').optional().trim()),
  body('intervalMinutes').optional().isInt({ min: 1, max: 60 }).toInt(),
  body('isActive').optional().isBoolean().toBoolean(),
], validate, ctrl.update);

router.delete('/:id', idRule, validate, ctrl.remove);

module.exports = router;
