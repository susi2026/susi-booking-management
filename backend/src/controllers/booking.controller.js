import { randomUUID } from 'node:crypto';

import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  bookingListSchema
} from '../validators/booking.validator.js';

const TABLE = 'bookings';

function generateBookingReference() {
  const year = new Intl.DateTimeFormat('en', {
    year: 'numeric',
    timeZone: 'Asia/Colombo'
  }).format(new Date());

  const suffix = randomUUID()
    .replace(/-/g, '')
    .slice(0, 12)
    .toUpperCase();

  return `BK-${year}-${suffix}`;
}

function notFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Booking not found'
  });
}

function handleError(error, res, next) {
  if (error.code === '22023') {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  if (error.code === '23505') {
    return res.status(409).json({
      success: false,
      message: 'Booking reference already exists'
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

// CREATE BOOKING
export async function createBooking(req, res, next) {
  try {
    const { events, ...booking } = req.body;

    const { data, error } = await supabaseAdmin.rpc(
      'studio_create_booking_with_team',
      {
        p_data: {
          ...booking,
          ref: generateBookingReference()
        },
        p_events: events
      }
    );

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: 'Booking created successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// LIST BOOKINGS
export async function getBookings(req, res, next) {
  try {
    const result = bookingListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid booking filters'
      });
    }

    const {
      page,
      limit,
      customer_id,
      occasion_id,
      status,
      search
    } = result.data;

    let query = supabaseAdmin
      .from(TABLE)
      .select('*', { count: 'exact' })
      .is('deleted_at', null);

    if (customer_id) {
      query = query.eq('customer_id', customer_id);
    }

    if (occasion_id) {
      query = query.eq('occasion_id', occasion_id);
    }

    if (status) {
      query = query.eq('status', status);
    }

    if (search) {
      const safeSearch = search
        .replace(/[(),."\\%_*]/g, ' ')
        .trim();

      if (safeSearch) {
        query = query.or(
          `ref.ilike.%${safeSearch}%,` +
          `customer_snapshot->>name.ilike.%${safeSearch}%`
        );
      }
    }

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(
        (page - 1) * limit,
        page * limit - 1
      );

    if (error) throw error;

    return res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil((count || 0) / limit)
      }
    });

  } catch (error) {
    next(error);
  }
}

// GET SINGLE BOOKING
export async function getBooking(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select('*, booking_events(*)')
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    const { data: balance, error: balanceError } =
      await supabaseAdmin
        .from('booking_balances')
        .select('*')
        .eq('booking_id', req.params.id)
        .maybeSingle();

    if (balanceError) throw balanceError;

    return res.json({
      success: true,
      data: {
        ...data,
        balance
      }
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE BOOKING
export async function updateBooking(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update(req.body)
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Booking updated successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE STATUS
export async function updateBookingStatus(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        status: req.body.status
      })
      .eq('id', req.params.id)
      .is('deleted_at', null)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Booking status updated successfully',
      data
    });

  } catch (error) {
    next(error);
  }
}