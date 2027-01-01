import {
  supabaseAdmin
} from '../database/supabase.js';

const allowedTables = [
  'occasions',
  'packages',
  'albums',
  'mini_events'
];

export function createCatalogController(table, label) {
  if (!allowedTables.includes(table)) {
    throw new Error('Invalid catalog table');
  }

  function notFound(res) {
    return res.status(404).json({
      success: false,
      message: `${label} not found`
    });
  }

  function handleError(error, res, next) {
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: `${label} already exists`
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

  async function validateRelations(body, res) {
    if (table !== 'packages' || !body.occasion_id) {
      return true;
    }

    const { data, error } = await supabaseAdmin
      .from('occasions')
      .select('id')
      .eq('id', body.occasion_id)
      .eq('is_active', true)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      res.status(400).json({
        success: false,
        message: 'Select a valid active occasion'
      });

      return false;
    }

    return true;
  }

  return {
    // LIST
    async getAll(req, res, next) {
      try {
        let query = supabaseAdmin
          .from(table)
          .select('*')
          .is('deleted_at', null);

        if (
          table === 'packages' &&
          typeof req.query.occasion_id === 'string'
        ) {
          query = query.eq(
            'occasion_id',
            req.query.occasion_id
          );
        }

        const { data, error } = await query
          .order('name', { ascending: true })
          .order('id', { ascending: true });

        if (error) throw error;

        return res.json({
          success: true,
          data
        });

      } catch (error) {
        next(error);
      }
    },

    // GET SINGLE
    async getOne(req, res, next) {
      try {
        const { data, error } = await supabaseAdmin
          .from(table)
          .select('*')
          .eq('id', req.params.id)
          .is('deleted_at', null)
          .maybeSingle();

        if (error) throw error;

        if (!data) return notFound(res);

        return res.json({
          success: true,
          data
        });

      } catch (error) {
        next(error);
      }
    },

    // CREATE
    async create(req, res, next) {
      try {
        if (!(await validateRelations(req.body, res))) {
          return;
        }

        const { data, error } = await supabaseAdmin
          .from(table)
          .insert(req.body)
          .select()
          .single();

        if (error) throw error;

        return res.status(201).json({
          success: true,
          message: `${label} created successfully`,
          data
        });

      } catch (error) {
        return handleError(error, res, next);
      }
    },

    // UPDATE
    async update(req, res, next) {
      try {
        if (!(await validateRelations(req.body, res))) {
          return;
        }

        const { data, error } = await supabaseAdmin
          .from(table)
          .update(req.body)
          .eq('id', req.params.id)
          .is('deleted_at', null)
          .select()
          .maybeSingle();

        if (error) throw error;

        if (!data) return notFound(res);

        return res.json({
          success: true,
          message: `${label} updated successfully`,
          data
        });

      } catch (error) {
        return handleError(error, res, next);
      }
    },

    // SOFT DELETE
    async remove(req, res, next) {
      try {
        const { data, error } = await supabaseAdmin
          .from(table)
          .update({
            deleted_at: new Date().toISOString()
          })
          .eq('id', req.params.id)
          .is('deleted_at', null)
          .select('id')
          .maybeSingle();

        if (error) throw error;

        if (!data) return notFound(res);

        return res.json({
          success: true,
          message: `${label} moved to trash successfully`,
          data
        });

      } catch (error) {
        next(error);
      }
    },

    // TRASH
    async getTrash(req, res, next) {
      try {
        const { data, error } = await supabaseAdmin
          .from(table)
          .select('*')
          .not('deleted_at', 'is', null)
          .order('deleted_at', { ascending: false });

        if (error) throw error;

        return res.json({
          success: true,
          data
        });

      } catch (error) {
        next(error);
      }
    },

    // RESTORE
    async restore(req, res, next) {
      try {
        const { data, error } = await supabaseAdmin
          .from(table)
          .update({
            deleted_at: null
          })
          .eq('id', req.params.id)
          .not('deleted_at', 'is', null)
          .select()
          .maybeSingle();

        if (error) throw error;

        if (!data) return notFound(res);

        return res.json({
          success: true,
          message: `${label} restored successfully`,
          data
        });

      } catch (error) {
        return handleError(error, res, next);
      }
    }
  };
}