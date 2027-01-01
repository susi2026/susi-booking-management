import { Router } from 'express';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  validate
} from '../validators/auth.validator.js';

import {
  createCatalogController
} from '../controllers/catalog.controller.js';
import {
  createMiniEventSchema,
  updateMiniEventSchema
} from '../validators/mini-event.validator.js';

import {
  createOccasionSchema,
  updateOccasionSchema,
  createPackageSchema,
  updatePackageSchema,
  createAlbumSchema,
  updateAlbumSchema
} from '../validators/catalog.validator.js';

function createCatalogRouter(
  table,
  label,
  createSchema,
  updateSchema
) {
  const router = Router();

  const controller = createCatalogController(
    table,
    label
  );

  const manage = authorize('admin', 'manager');

  router.use(authenticate);

  router.use(
    authorize('admin', 'manager', 'staff')
  );

  router.get('/', controller.getAll);

  router.get(
    '/trash',
    manage,
    controller.getTrash
  );

  router.get('/:id', controller.getOne);

  router.post(
    '/',
    manage,
    validate(createSchema),
    controller.create
  );

  router.patch(
    '/:id',
    manage,
    validate(updateSchema),
    controller.update
  );

  router.delete(
    '/:id',
    manage,
    controller.remove
  );

  router.post(
    '/:id/restore',
    manage,
    controller.restore
  );

  return router;
}

export const occasionRoutes = createCatalogRouter(
  'occasions',
  'Occasion',
  createOccasionSchema,
  updateOccasionSchema
);

export const packageRoutes = createCatalogRouter(
  'packages',
  'Package',
  createPackageSchema,
  updatePackageSchema
);

export const albumRoutes = createCatalogRouter(
  'albums',
  'Album',
  createAlbumSchema,
  updateAlbumSchema
);
export const miniEventRoutes = createCatalogRouter(
  'mini_events',
  'Mini event',
  createMiniEventSchema,
  updateMiniEventSchema
);