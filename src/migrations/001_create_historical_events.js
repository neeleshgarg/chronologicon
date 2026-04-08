exports.up = function (knex) {
  return knex.raw('CREATE EXTENSION IF NOT EXISTS "pgcrypto"').then(() =>
    knex.schema.createTable('historical_events', (table) => {
      table.uuid('event_id').primary();
      table.string('event_name', 500).notNullable();
      table.text('description');
      table.timestamp('start_date', { useTz: true }).notNullable().index();
      table.timestamp('end_date', { useTz: true }).notNullable().index();
      table.integer('duration_minutes').notNullable();
      table
        .uuid('parent_event_id')
        .references('event_id')
        .inTable('historical_events')
        .onDelete('SET NULL')
        .index();
      table.jsonb('metadata').defaultTo('{}');
      table.timestamps(true, true);
    })
  );
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('historical_events');
};
