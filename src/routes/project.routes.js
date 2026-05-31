const router = require('express').Router();
const { listProjects, getProject, createProject, updateProject, deleteProject } = require('../controllers/project.controller');
const { authenticate } = require('../middleware/authenticate');
const { authorize } = require('../middleware/rbac');
const { validate } = require('../middleware/validate');
const { createProjectSchema, updateProjectSchema, uuidParam } = require('../validators/schemas');

router.use(authenticate);

router.get('/', listProjects);
router.get('/:id', validate({ params: uuidParam }), getProject);
router.post('/', authorize('ADMIN', 'MANAGER'), validate(createProjectSchema), createProject);
router.patch('/:id', authorize('ADMIN', 'MANAGER'), validate({ params: uuidParam, body: updateProjectSchema }), updateProject);
router.delete('/:id', authorize('ADMIN'), validate({ params: uuidParam }), deleteProject);

module.exports = router;
