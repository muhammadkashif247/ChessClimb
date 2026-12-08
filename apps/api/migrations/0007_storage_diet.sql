-- Stop keeping the PGN. Moves and clocks are kept only for the newest 100 games (cron prunes the rest).
alter table games drop column pgn;
alter table games alter column moves_uci drop not null;
alter table games alter column my_clocks drop not null;
alter table games alter column my_times drop not null;
