const router = require('express').Router();
const { overdueByUser, summary } = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/rbac');

router.use(authenticate);
router.use(authorize('ADMIN', 'MANAGER'));

router.get('/overdue', overdueByUser);
router.get('/summary', summary);

module.exports = router;
