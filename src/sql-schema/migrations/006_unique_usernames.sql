-- Usernames show beside reports, so two members must not share one.
CREATE UNIQUE INDEX "user_name_key" ON "user"("name");
