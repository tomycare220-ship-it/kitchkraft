import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// Authenticated users synchronized from Firebase Auth UID
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  photoUrl: text('photo_url').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relational saved kitchen blueprints & AI project notes
export const savedBlueprints = pgTable('saved_blueprints', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  machineCategory: text('machine_category').notNull().default('Commercial Kitchen'),
  notes: text('notes').notNull(),
  aiModel: text('ai_model').notNull().default('gemini-4-hydrogen'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Arcade leaderboard scores for KitchKraft Rush Hour
export const gameScores = pgTable('game_scores', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  playerName: text('player_name').notNull(),
  score: integer('score').notNull(),
  waveReached: integer('wave_reached').notNull().default(1),
  ordersServed: integer('orders_served').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  blueprints: many(savedBlueprints),
  scores: many(gameScores),
}));

export const savedBlueprintsRelations = relations(savedBlueprints, ({ one }) => ({
  author: one(users, {
    fields: [savedBlueprints.userId],
    references: [users.id],
  }),
}));

export const gameScoresRelations = relations(gameScores, ({ one }) => ({
  player: one(users, {
    fields: [gameScores.userId],
    references: [users.id],
  }),
}));
