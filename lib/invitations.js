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
  const query = () => db.prepare(`SELECT i.room, a.handle, i.sender=? AS outgoing, cr.room IS NOT NULL AS casual
    FROM invitations i JOIN challenges c ON c.id=i.room LEFT JOIN casual_rooms cr ON cr.room=i.room
    JOIN accounts a ON a.id=CASE WHEN i.sender=? THEN i.recipient ELSE i.sender END
    WHERE (i.sender=? OR i.recipient=?) AND c.expires_at>?`).bind(me,me,me,me,Date.now()).all();
  try { return (await query()).results; }
  catch (err) {
    if (!/no such table: (?:main\.)?(?:invitations|casual_rooms)/i.test(err.message)) throw err;
    await ensureInvitations(db);
    await ensureCasualRooms(db);
    return (await query()).results;
  }
}

export async function cancelInvite(db, me, room) {
  await db.prepare(`DELETE FROM challenges WHERE id IN (
    SELECT room FROM invitations WHERE room=? AND (sender=? OR recipient=?)
  ) AND NOT EXISTS (SELECT 1 FROM challenge_players WHERE challenge_id=? AND seat=2)`)
    .bind(room,me,me,room).run();
}

// Existing rooms retain their original eligibility. A marker opts a room and
// its rematches out of ratings without dropping either player's identity.
export async function ensureCasualRooms(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS casual_rooms (
    room TEXT PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE
  )`).run();
}
