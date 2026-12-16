CREATE TABLE user_activities (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(40) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX user_activities_created_at_idx
  ON user_activities (created_at DESC);

CREATE INDEX user_activities_user_id_idx
  ON user_activities (user_id);

CREATE INDEX user_activities_action_idx
  ON user_activities (action);

-- Sample rows so the activity page is ready to show. Skipped when those staff accounts are absent.
INSERT INTO user_activities (user_id, action, description, created_at)
SELECT u.id, sample.action, sample.description, NOW() - sample.ago
FROM (
  VALUES
    ('admin@saptakoshi.com'::text, 'SIGNED_IN'::text, 'Signed in to the admin portal'::text, INTERVAL '1 hour'),
    ('ram@saptakoshi.com', 'SIGNED_IN', 'Signed in to the staff portal', INTERVAL '40 minutes'),
    ('ram@saptakoshi.com', 'UPLOADED_DOCUMENT', 'Uploaded an account opening document for Sita Rai', INTERVAL '22 minutes'),
    ('checker1@saptakoshi.com', 'SIGNED_IN', 'Signed in to the staff portal', INTERVAL '18 minutes'),
    ('checker1@saptakoshi.com', 'APPROVED_DOCUMENT', 'Approved the account opening document for Sita Rai', INTERVAL '14 minutes'),
    ('checker2@saptakoshi.com', 'REJECTED_DOCUMENT', 'Rejected an account opening document. The citizenship copy was unclear.', INTERVAL '3 hours'),
    ('ram@saptakoshi.com', 'UPLOADED_DOCUMENT', 'Uploaded an account opening document for Hari Thapa', INTERVAL '5 hours'),
    ('admin@saptakoshi.com', 'CREATED_USER', 'Created a staff account for Checker Two', INTERVAL '26 hours'),
    ('checker1@saptakoshi.com', 'APPROVED_DOCUMENT', 'Approved the account opening document for Anita Karki', INTERVAL '27 hours')
) AS sample(email, action, description, ago)
JOIN users u ON lower(u.email) = lower(sample.email);
