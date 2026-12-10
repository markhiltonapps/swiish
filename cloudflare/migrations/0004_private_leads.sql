-- Lead privacy: when 1, everyone (owners and admins included) sees only the leads that belong to them.
ALTER TABLE accounts ADD COLUMN private_leads INTEGER NOT NULL DEFAULT 0;
