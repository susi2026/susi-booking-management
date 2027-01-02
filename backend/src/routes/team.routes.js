import { Router } from 'express';
import { z } from 'zod';

import {
  authenticate,
  authorize
} from '../middleware/auth.js';

import {
  supabaseAdmin
} from '../database/supabase.js';

const router = Router();

const MEMBERS = 'team_members';
const SCHEDULE = 'team_schedule';

router.use(authenticate);
router.use(authorize('admin'));

/* ==========================================
   VALIDATION
========================================== */

const idSchema = z.string().trim().min(1).max(128);

const dateTime = z.string().datetime({
  offset: true
});

const memberSchema = z.object({
  full_name: z.string().trim().min(2).max(150),

  phone: z.string().trim().max(30)
    .nullable().optional(),

  email: z.union([
    z.string().email(),
    z.literal('')
  ]).nullable().optional(),

  roles: z.array(
    z.string().trim().min(1).max(100)
  ).max(20).default([]),

  notes: z.string().max(3000).default(''),

  is_active: z.boolean().default(true)
}).strict();

const updateMemberSchema = memberSchema.partial();

const assignmentSchema = z.object({
  members: z.array(
    z.object({
      team_member_id: idSchema,

      assigned_role: z.string()
        .trim()
        .max(100)
        .nullable()
        .optional()
    }).strict()
  ).max(100)
}).strict();

const availabilitySchema = z.object({
  starts_at: dateTime,
  ends_at: dateTime,

  type: z.enum([
    'main',
    'mini'
  ]).optional(),

  booking_id: idSchema.optional()
}).refine(
  data => Date.parse(data.ends_at) >
    Date.parse(data.starts_at),
  {
    message: 'End time must be after start time'
  }
).refine(
  data => !data.booking_id || Boolean(data.type),
  {
    message: 'Booking type is required'
  }
);

const unavailableSchema = z.object({
  team_member_id: idSchema,

  starts_at: dateTime,
  ends_at: dateTime,

  reason: z.string()
    .trim()
    .min(1)
    .max(300),

  notes: z.string()
    .max(3000)
    .default('')
}).strict().refine(
  data => Date.parse(data.ends_at) >
    Date.parse(data.starts_at),
  {
    message: 'End time must be after start time'
  }
);

const paginationSchema = z.object({
  page: z.coerce.number()
    .int().min(1).default(1),

  limit: z.coerce.number()
    .int().min(1).max(100).default(100)
});

/* ==========================================
   HELPERS
========================================== */

function bookingType(value) {
  return z.enum([
    'main',
    'mini'
  ]).parse(value) === 'main'
    ? 'Main Booking'
    : 'Mini Booking';
}

function notFound(res, message) {
  return res.status(404).json({
    success: false,
    message
  });
}

function handleError(error, res, next) {
  if (error instanceof z.ZodError) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map(issue => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
  }

  if (error.code === '23P01') {
    return res.status(409).json({
      success: false,
      message:
        'One or more selected team members are already ' +
        'booked or unavailable during this time.'
    });
  }

  if (
    error.code === 'P0001' &&
    error.message?.startsWith('Team:')
  ) {
    return res.status(409).json({
      success: false,
      message: error.message.replace(/^Team:\s*/, '')
    });
  }

  if (error.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'This assignment already exists'
    });
  }

  if (error.code === '23503') {
    return res.status(409).json({
      success: false,
      message: 'Invalid related record'
    });
  }

  return next(error);
}

function run(handler) {
  return async (req, res, next) => {
    try {
      return await handler(req, res);
    } catch (error) {
      return handleError(error, res, next);
    }
  };
}

function pagination(page, limit, count) {
  return {
    page,
    limit,
    total: count || 0,
    totalPages: Math.ceil((count || 0) / limit)
  };
}

/* ==========================================
   TEAM MEMBERS
========================================== */

// List team members
router.get('/members', run(async (req, res) => {
  const { page, limit } =
    paginationSchema.parse(req.query);

  let query = supabaseAdmin
    .from(MEMBERS)
    .select('*', { count: 'exact' });

  if (req.query.archived === 'true') {
    query = query.not('deleted_at', 'is', null);
  } else {
    query = query.is('deleted_at', null);
  }

  const { data, error, count } = await query
    .order('full_name', { ascending: true })
    .order('id', { ascending: true })
    .range(
      (page - 1) * limit,
      page * limit - 1
    );

  if (error) throw error;

  return res.json({
    success: true,
    data,
    pagination: pagination(page, limit, count)
  });
}));

// Create team member
router.post('/members', run(async (req, res) => {
  const body = memberSchema.parse(req.body);

  const { data, error } = await supabaseAdmin
    .from(MEMBERS)
    .insert(body)
    .select()
    .single();

  if (error) throw error;

  return res.status(201).json({
    success: true,
    message: 'Team member created successfully',
    data
  });
}));

// Get team member
router.get('/members/:id', run(async (req, res) => {
  const id = idSchema.parse(req.params.id);

  const { data, error } = await supabaseAdmin
    .from(MEMBERS)
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    return notFound(res, 'Team member not found');
  }

  return res.json({
    success: true,
    data
  });
}));

// Update team member
router.patch('/members/:id', run(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const body = updateMemberSchema.parse(req.body);

  if (!Object.keys(body).length) {
    return res.status(400).json({
      success: false,
      message: 'No changes provided'
    });
  }

  const { data, error } = await supabaseAdmin
    .from(MEMBERS)
    .update(body)
    .eq('id', id)
    .is('deleted_at', null)
    .select()
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    return notFound(res, 'Team member not found');
  }

  return res.json({
    success: true,
    message: 'Team member updated successfully',
    data
  });
}));

// Archive team member
router.delete('/members/:id', run(async (req, res) => {
  const id = idSchema.parse(req.params.id);

  const { data, error } = await supabaseAdmin
    .from(MEMBERS)
    .update({
      is_active: false,
      deleted_at: new Date().toISOString()
    })
    .eq('id', id)
    .is('deleted_at', null)
    .select()
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    return notFound(res, 'Team member not found');
  }

  return res.json({
    success: true,
    message: 'Team member archived successfully',
    data
  });
}));

// Restore archived team member
router.post('/members/:id/restore', run(async (req, res) => {
  const id = idSchema.parse(req.params.id);

  const { data, error } = await supabaseAdmin
    .from(MEMBERS)
    .update({
      deleted_at: null,
      is_active: true
    })
    .eq('id', id)
    .not('deleted_at', 'is', null)
    .select()
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    return notFound(res, 'Archived team member not found');
  }

  return res.json({
    success: true,
    message: 'Team member restored successfully',
    data
  });
}));

/* ==========================================
   TEAM AVAILABILITY
========================================== */

router.get('/availability', run(async (req, res) => {
  const body = availabilitySchema.parse(req.query);

  const { data, error } = await supabaseAdmin.rpc(
    'studio_team_available',
    {
      p_from: body.starts_at,
      p_to: body.ends_at,

      p_type: body.type
        ? bookingType(body.type)
        : null,

      p_id: body.booking_id || null
    }
  );

  if (error) throw error;

  const members = data || [];

  return res.json({
    success: true,

    summary: {
      total: members.length,

      available: members.filter(
        member => member.available
      ).length,

      unavailable: members.filter(
        member => !member.available
      ).length
    },

    data: members
  });
}));

/* ==========================================
   BOOKING ASSIGNMENTS
========================================== */

// Get assignments for a booking
router.get('/assignments/:type/:id', run(async (req, res) => {
  const type = bookingType(req.params.type);
  const id = idSchema.parse(req.params.id);

  const foreignKey = type === 'Main Booking'
    ? 'booking_event_id'
    : 'mini_booking_id';

  const { data, error } = await supabaseAdmin
    .from(SCHEDULE)
    .select(`
      *,
      team_members(
        id,
        full_name,
        phone,
        roles,
        is_active
      )
    `)
    .eq('schedule_type', type)
    .eq(foreignKey, id)
    .eq('status', 'Active')
    .order('created_at', { ascending: true });

  if (error) throw error;

  return res.json({
    success: true,
    data
  });
}));

// Replace team assignments atomically
router.put('/assignments/:type/:id', run(async (req, res) => {
  const type = bookingType(req.params.type);
  const id = idSchema.parse(req.params.id);
  const body = assignmentSchema.parse(req.body);

  const { data, error } = await supabaseAdmin.rpc(
    'studio_team_replace',
    {
      p_type: type,
      p_id: id,
      p_members: body.members
    }
  );

  if (error) throw error;

  return res.json({
    success: true,
    message: 'Team assignments updated successfully',
    data
  });
}));

/* ==========================================
   LEAVE / UNAVAILABILITY
========================================== */

// Set team member unavailable
router.post('/unavailability', run(async (req, res) => {
  const body = unavailableSchema.parse(req.body);

  const { data, error } = await supabaseAdmin
    .from(SCHEDULE)
    .insert({
      ...body,
      schedule_type: 'Unavailable',
      status: 'Active'
    })
    .select()
    .single();

  if (error) throw error;

  return res.status(201).json({
    success: true,
    message: 'Unavailability recorded successfully',
    data
  });
}));

// Cancel unavailability
router.delete('/unavailability/:id', run(async (req, res) => {
  const id = idSchema.parse(req.params.id);

  const { data, error } = await supabaseAdmin
    .from(SCHEDULE)
    .update({
      status: 'Cancelled',
      lifecycle_released: false
    })
    .eq('id', id)
    .eq('schedule_type', 'Unavailable')
    .eq('status', 'Active')
    .select()
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    return notFound(res, 'Active unavailability not found');
  }

  return res.json({
    success: true,
    message: 'Unavailability cancelled successfully',
    data
  });
}));

/* ==========================================
   TEAM SCHEDULE / CALENDAR
========================================== */

router.get('/schedule', run(async (req, res) => {
  const { page, limit } =
    paginationSchema.parse(req.query);

  const filters = z.object({
    from: dateTime,
    to: dateTime,

    team_member_id: idSchema.optional(),

    status: z.enum([
      'Active',
      'Completed',
      'Cancelled'
    ]).optional(),

    schedule_type: z.enum([
      'Main Booking',
      'Mini Booking',
      'Unavailable'
    ]).optional()
  }).refine(
    data => Date.parse(data.to) > Date.parse(data.from),
    {
      message: 'Invalid schedule period'
    }
  ).parse(req.query);

  let query = supabaseAdmin
    .from(SCHEDULE)
    .select(`
      *,
      team_members(
        id,
        full_name,
        roles,
        is_active
      )
    `, { count: 'exact' })
    .lt('starts_at', filters.to)
    .gt('ends_at', filters.from);

  if (filters.team_member_id) {
    query = query.eq(
      'team_member_id',
      filters.team_member_id
    );
  }

  if (filters.status) {
    query = query.eq(
      'status',
      filters.status
    );
  }

  if (filters.schedule_type) {
    query = query.eq(
      'schedule_type',
      filters.schedule_type
    );
  }

  const { data, error, count } = await query
    .order('starts_at', { ascending: true })
    .order('id', { ascending: true })
    .range(
      (page - 1) * limit,
      page * limit - 1
    );

  if (error) throw error;

  return res.json({
    success: true,
    data,
    pagination: pagination(page, limit, count)
  });
}));

export default router;