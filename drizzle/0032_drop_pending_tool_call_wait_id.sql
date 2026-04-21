-- Use id (PK) instead of wait_id; the unique constraint on wait_id is dropped with the column
ALTER TABLE "pending_tool_call" DROP COLUMN "wait_id";
