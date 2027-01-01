import { Router } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand
} from '@aws-sdk/client-s3';

import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env, r2Configured } from '../config/env.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { supabaseAdmin } from '../database/supabase.js';

const router = Router();

router.use(authenticate);
router.use(authorize('admin'));

const tables = {
  occasions: 'occasions',
  albums: 'albums',
  'mini-events': 'mini_events'
};

const client = r2Configured
  ? new S3Client({
      region: 'auto',
      endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY
      }
    })
  : null;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  }
});

function imageType(buffer) {
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from('89504e470d0a1a0a', 'hex')
    )
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 255 &&
    buffer[1] === 216 &&
    buffer[2] === 255
  ) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

async function signedUrl(key) {
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: key
    }),
    { expiresIn: 3600 }
  );
}

router.use((req, res, next) => {
  if (!client) {
    return res.status(503).json({
      success: false,
      message: 'Storage is not configured'
    });
  }

  next();
});

router.post(
  '/:type/:id/image',
  upload.single('image'),
  async (req, res, next) => {
    try {
      const table = tables[req.params.type];

      if (!Object.hasOwn(tables, req.params.type)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid catalog type'
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Image is required'
        });
      }

      const format = imageType(req.file.buffer);

      if (!format) {
        return res.status(400).json({
          success: false,
          message: 'Only PNG, JPEG and WebP images are supported'
        });
      }

      const { data: record, error: findError } =
        await supabaseAdmin
          .from(table)
          .select('id')
          .eq('id', req.params.id)
          .is('deleted_at', null)
          .maybeSingle();

      if (findError) throw findError;

      if (!record) {
        return res.status(404).json({
          success: false,
          message: 'Catalog record not found'
        });
      }

      const key =
        `catalog/${table}/${record.id}/${randomUUID()}.${format.ext}`;

      await client.send(
        new PutObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
          Body: req.file.buffer,
          ContentType: format.mime
        })
      );

      const { data, error } = await supabaseAdmin
        .from(table)
        .update({ image_key: key })
        .eq('id', record.id)
        .is('deleted_at', null)
        .select('id,image_key')
        .single();

      if (error) throw error;

      return res.status(201).json({
        success: true,
        data: {
          ...data,
          url: await signedUrl(key)
        }
      });

    } catch (error) {
      next(error);
    }
  }
);

router.get('/:type/:id/image', async (req, res, next) => {
  try {
    if (!Object.hasOwn(tables, req.params.type)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid catalog type'
      });
    }

    const { data, error } = await supabaseAdmin
      .from(tables[req.params.type])
      .select('image_key')
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw error;

    if (!data?.image_key) {
      return res.status(404).json({
        success: false,
        message: 'Image not found'
      });
    }

    res.set('Cache-Control', 'no-store');

    return res.json({
      success: true,
      data: {
        image_key: data.image_key,
        url: await signedUrl(data.image_key)
      }
    });

  } catch (error) {
    next(error);
  }
});

export default router;
