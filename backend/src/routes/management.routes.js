import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  updateSettingsSchema
} from '../validators/management.validator.js';

import {
  getSettings,
  updateSettings,
  getAuditLogs,
  getTrash
} from '../controllers/management.controller.js';

const router = Router();

router.use(authenticate);
router.use(authorize('admin'));

router.get('/settings', getSettings);

router.patch(
  '/settings',
  validate(updateSettingsSchema),
  updateSettings
);

router.get('/audit-logs', getAuditLogs);

router.get('/trash', getTrash);

export default router;