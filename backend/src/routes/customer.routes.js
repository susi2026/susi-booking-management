import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  createCustomerSchema,
  updateCustomerSchema
} from '../validators/customer.validator.js';

import {
  getCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getDeletedCustomers,
  restoreCustomer
} from '../controllers/customer.controller.js';

const router = Router();

router.use(authenticate);

router.use(
  authorize('admin', 'manager', 'staff')
);

router.get('/', getCustomers);

router.get(
  '/trash',
  authorize('admin', 'manager'),
  getDeletedCustomers
);

router.get('/:id', getCustomer);

router.post(
  '/',
  validate(createCustomerSchema),
  createCustomer
);

router.patch(
  '/:id',
  validate(updateCustomerSchema),
  updateCustomer
);

router.delete(
  '/:id',
  authorize('admin', 'manager'),
  deleteCustomer
);

router.post(
  '/:id/restore',
  authorize('admin', 'manager'),
  restoreCustomer
);

export default router;