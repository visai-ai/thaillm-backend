import { db } from "@/db";
import { arenaVote } from "../../drizzle/schema";
import { eq, desc, sql, isNotNull } from "drizzle-orm";

export class ArenaRepository {
  async createSession(data: {
    userId?: string;
    question: string;
    modelAName: string;
    modelBName: string;
  }) {
    const [row] = await db.insert(arenaVote).values(data).returning();
    return row;
  }

  async findById(id: string) {
    const [row] = await db.select().from(arenaVote).where(eq(arenaVote.id, id));
    return row ?? null;
  }

  async updateAnswers(id: string, answerA: string, answerB: string) {
    const [row] = await db
      .update(arenaVote)
      .set({ answerA, answerB })
      .where(eq(arenaVote.id, id))
      .returning();
    return row;
  }

  async updateSingleAnswer(id: string, side: "a" | "b", answer: string, modelName: string) {
    const set = side === "a"
      ? { answerA: answer, modelAName: modelName }
      : { answerB: answer, modelBName: modelName };
    const [row] = await db
      .update(arenaVote)
      .set(set)
      .where(eq(arenaVote.id, id))
      .returning();
    return row;
  }

  async submitVote(id: string, voteKey: string, userId: string) {
    const result = await db.execute(sql`
      UPDATE arena_vote
      SET vote_key = ${voteKey},
          chosen_model = CASE
            WHEN ${voteKey} = 'A' THEN model_a_name
            WHEN ${voteKey} = 'B' THEN model_b_name
            ELSE NULL
          END
      WHERE id = ${id}
        AND vote_key IS NULL
        AND user_id = ${userId}
      RETURNING *
    `);
    return result.rows[0] ?? null;
  }

  async getLeaderboard() {
    const results = await db.execute(sql`
      SELECT
        m.model_name,
        COUNT(*)::int as total_battles,
        COUNT(CASE WHEN m.chosen_model = m.model_name THEN 1 END)::int as wins,
        COUNT(CASE WHEN m.vote_key = 'EQUAL' THEN 1 END)::int as draws,
        COUNT(CASE WHEN m.vote_key = 'NO' THEN 1 END)::int as both_bad,
        COUNT(CASE WHEN m.chosen_model IS NOT NULL AND m.chosen_model != m.model_name THEN 1 END)::int as losses
      FROM (
        SELECT model_a_name AS model_name, chosen_model, vote_key
          FROM arena_vote WHERE vote_key IS NOT NULL
        UNION ALL
        SELECT model_b_name AS model_name, chosen_model, vote_key
          FROM arena_vote WHERE vote_key IS NOT NULL
      ) m
      GROUP BY m.model_name
      ORDER BY wins DESC
    `);

    const rows = results.rows as { total_battles: number }[];
    const totalVotes = Math.floor(
      rows.reduce((sum, r) => sum + Number(r.total_battles), 0) / 2,
    );

    return { models: results.rows, totalVotes };
  }

  async getHeadToHead() {
    const results = await db.execute(sql`
      SELECT
        LEAST(model_a_name, model_b_name) as model_a,
        GREATEST(model_a_name, model_b_name) as model_b,
        COUNT(*)::int as total,
        COUNT(CASE WHEN chosen_model = LEAST(model_a_name, model_b_name) THEN 1 END)::int as a_wins,
        COUNT(CASE WHEN chosen_model = GREATEST(model_a_name, model_b_name) THEN 1 END)::int as b_wins,
        COUNT(CASE WHEN vote_key = 'EQUAL' THEN 1 END)::int as equal,
        COUNT(CASE WHEN vote_key = 'NO' THEN 1 END)::int as both_bad
      FROM arena_vote
      WHERE vote_key IS NOT NULL
      GROUP BY LEAST(model_a_name, model_b_name), GREATEST(model_a_name, model_b_name)
      ORDER BY total DESC
    `);
    return results.rows;
  }

  async getVoteTypeBreakdown() {
    const results = await db.execute(sql`
      SELECT vote_key, COUNT(*)::int as count
      FROM arena_vote
      WHERE vote_key IS NOT NULL
      GROUP BY vote_key
      ORDER BY count DESC
    `);
    return results.rows;
  }

  async getRecentVotes(limit: number = 10) {
    return db
      .select({
        id: arenaVote.id,
        question: arenaVote.question,
        modelAName: arenaVote.modelAName,
        modelBName: arenaVote.modelBName,
        voteKey: arenaVote.voteKey,
        chosenModel: arenaVote.chosenModel,
        createdAt: arenaVote.createdAt,
      })
      .from(arenaVote)
      .where(isNotNull(arenaVote.voteKey))
      .orderBy(desc(arenaVote.createdAt))
      .limit(limit);
  }

  async getAllVotesForExport() {
    return db
      .select({
        id: arenaVote.id,
        question: arenaVote.question,
        modelAName: arenaVote.modelAName,
        modelBName: arenaVote.modelBName,
        answerA: arenaVote.answerA,
        answerB: arenaVote.answerB,
        voteKey: arenaVote.voteKey,
        chosenModel: arenaVote.chosenModel,
        createdAt: arenaVote.createdAt,
      })
      .from(arenaVote)
      .where(isNotNull(arenaVote.voteKey))
      .orderBy(desc(arenaVote.createdAt));
  }
}

export const arenaRepository = new ArenaRepository();
