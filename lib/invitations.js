// Bootstrap on older Pages deployments without requiring a manual migration.
export async function ensureInvitations(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS invitations (
    room TEXT PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE,
    sender INTEGER NOT NULL REFERENCES accounts(id),
    recipient INTEGER NOT NULL REFERENCES accounts(id),
    UNIQUE(sender,recipient)
  )`).run();
}

export async function pendingInvites(db, me) {
  const query = () => db.prepare(`SELECT i.room, a.handle, i.sender=? AS outgoing
    FROM invitations i JOIN challenges c ON c.id=i.room
    JOIN accounts a ON a.id=CASE WHEN i.sender=? THEN i.recipient ELSE i.sender END
    WHERE (i.sender=? OR i.recipient=?) AND c.expires_at>?`).bind(me,me,me,me,Date.now()).all();
  try { return (await query()).results; }
  catch (err) {
    if (!/no such table: invitations/i.test(err.message)) throw err;
    await ensureInvitations(db);
    return (await query()).results;
  }
}

export async function cancelInvite(db, me, room) {
  await db.prepare(`DELETE FROM challenges WHERE id IN (
    SELECT room FROM invitations WHERE room=? AND (sender=? OR recipient=?)
  ) AND NOT EXISTS (SELECT 1 FROM challenge_players WHERE challenge_id=? AND seat=2)`)
    .bind(room,me,me,room).run();
}
