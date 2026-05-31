const router = require('express').Router();
const {
  listTasks, getTask, createTask, updateTask, updateTaskStatus, deleteTask,
} = require('../controllers/task.controller');
const { authenticate } = require('../middleware/authenticate');
const { validate } = require('../middleware/validate');
const {
  createTaskSchema, updateTaskSchema, updateStatusSchema, taskQuerySchema, uuidParam,
} = require('../validators/schemas');

router.use(authenticate);

// All roles can list/view (service layer enforces MEMBER restriction)
router.get('/', validate({ query: taskQuerySchema }), listTasks);
router.get('/:id', validate({ params: uuidParam }), getTask);

// Create/update/delete — service layer enforces ADMIN/MANAGER only
router.post('/', validate(createTaskSchema), createTask);
router.patch('/:id', validate({ params: uuidParam, body: updateTaskSchema }), updateTask);
router.patch('/:id/status', validate({ params: uuidParam, body: updateStatusSchema }), updateTaskStatus);
router.delete('/:id', validate({ params: uuidParam }), deleteTask);

module.exports = router;
