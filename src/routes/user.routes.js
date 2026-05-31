const router = require('express').Router();
const { listUsers, getUser, updateUser, deleteUser } = require('../controllers/user.controller');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/rbac');
const { validate } = require('../middleware/validate');
const { updateUserSchema, uuidParam } = require('../validators/schemas');

router.use(authenticate);

// Any authenticated user can list org members (needed to assign tasks)
router.get('/', listUsers);
router.get('/:id', validate({ params: uuidParam }), getUser);

// Role-restricted mutations
router.patch('/:id', validate({ params: uuidParam, body: updateUserSchema }), updateUser);
router.delete('/:id', authorize('ADMIN'), validate({ params: uuidParam }), deleteUser);

module.exports = router;
