import {
  supabaseAdmin
} from '../database/supabase.js';

import {
  eventListSchema
} from '../validators/booking-event.validator.js';

const TABLE = 'booking_events';

function notFound(res) {
  return res.status(404).json({
    success: false,
    message: 'Booking event not found'
  });
}

function handleError(error, res, next) {
  if (
    error.code === '22023' ||
    error.code === '23514'
  ) {
    return res.status(400).json({
      success: false,
      message: error.code === '23514'
        ? 'Invalid event time or status'
        : error.message
    });
  }

  if (error.code === '23503') {
    return res.status(409).json({
      success: false,
      message: 'Invalid booking reference'
    });
  }

  return next(error);
}

// LIST EVENTS / CALENDAR
export async function getEvents(req, res, next) {
  try {
    const result = eventListSchema.safeParse(req.query);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event filters'
      });
    }

    const {
      booking_id,
      from,
      to,
      status,
      page,
      limit
    } = result.data;

    let query = supabaseAdmin
      .from(TABLE)
      .select(`
        *,
        bookings!inner(
          id,
          ref,
          customer_snapshot,
          occasion_id,
          status,
          deleted_at
        )
      `, { count: 'exact' })
      .is('bookings.deleted_at', null);

    if (booking_id) {
      query = query.eq('booking_id', booking_id);
    }

    if (from) {
      query = query.gte('event_date', from);
    }

    if (to) {
      query = query.lte('event_date', to);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data, error, count } = await query
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true })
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
    return handleError(error, res, next);
  }
}

// GET SINGLE EVENT
export async function getEvent(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select(`
        *,
        bookings!inner(
          id,
          ref,
          customer_snapshot,
          status,
          deleted_at
        )
      `)
      .eq('id', req.params.id)
      .is('bookings.deleted_at', null)
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// ADD EVENT TO BOOKING
export async function createEvent(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .insert({
        ...req.body,
        booking_id: req.params.bookingId
      })
      .select()
      .single();

    if (error) throw error;

    return res.status(201).json({
      success: true,
      message: 'Booking event created successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// UPDATE EVENT
export async function updateEvent(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update(req.body)
      .eq('id', req.params.id)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Booking event updated successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// UPDATE EVENT STATUS
export async function updateEventStatus(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        status: req.body.status
      })
      .eq('id', req.params.id)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Event status updated successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}

// CANCEL EVENT
export async function cancelEvent(req, res, next) {
  try {
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .update({
        status: 'Cancelled'
      })
      .eq('id', req.params.id)
      .select()
      .maybeSingle();

    if (error) throw error;

    if (!data) return notFound(res);

    return res.json({
      success: true,
      message: 'Booking event cancelled successfully',
      data
    });

  } catch (error) {
    return handleError(error, res, next);
  }
}