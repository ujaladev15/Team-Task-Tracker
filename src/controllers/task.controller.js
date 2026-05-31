const taskService = require('../services/task.service');
const { successResponse } = require('../utils/errors');

async function listTasks(req, res, next) {
  try {
    const result = await taskService.listTasks(req.query, req.user);
    return successResponse(res, result.tasks, 200, result.meta);
  } catch (err) { next(err); }
}

async function getTask(req, res, next) {
  try {
    const task = await taskService.getTask(req.params.id, req.user);
    return successResponse(res, task);
  } catch (err) { next(err); }
}

async function createTask(req, res, next) {
  try {
    const task = await taskService.createTask(req.body, req.user);
    return successResponse(res, task, 201);
  } catch (err) { next(err); }
}

async function updateTask(req, res, next) {
  try {
    const task = await taskService.updateTask(req.params.id, req.body, req.user);
    return successResponse(res, task);
  } catch (err) { next(err); }
}

async function updateTaskStatus(req, res, next) {
  try {
    const task = await taskService.updateTaskStatus(req.params.id, req.body.status, req.user);
    return successResponse(res, task);
  } catch (err) { next(err); }
}

async function deleteTask(req, res, next) {
  try {
    await taskService.deleteTask(req.params.id, req.user);
    return res.status(204).end();
  } catch (err) { next(err); }
}

module.exports = { listTasks, getTask, createTask, updateTask, updateTaskStatus, deleteTask };
