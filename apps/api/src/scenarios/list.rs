//! `GET /v1/scenarios`: the user's scenarios grouped by theme, each with its best run status.
use anyhow::Result;
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::rules::{title, THEMES};

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Item {
    pub id: Uuid,
    pub game_id: Uuid,
    pub opp_username: String,
    pub end_time: DateTime<Utc>,
    /// The user's result in the game: `win`, `loss` or `draw`.
    pub result: String,
    pub move_number: i32,
    pub objective: String,
    pub start_cp: Option<i32>,
    pub best_status: String,
}

#[derive(Debug, sqlx::FromRow)]
struct Row {
    theme: String,
    #[sqlx(flatten)]
    item: Item,
}

#[derive(Debug, Serialize)]
pub struct Group {
    pub theme: &'static str,
    pub title: &'static str,
    pub items: Vec<Item>,
}

/// Contract `GET /v1/scenarios`. Themes with no scenarios are left out.
#[derive(Debug, Serialize)]
pub struct Groups {
    pub groups: Vec<Group>,
}

pub async fn groups(db: &PgPool, user_id: Uuid) -> Result<Groups> {
    let rows = sqlx::query_as::<_, Row>(
        "select s.theme, s.id, s.game_id, g.opp_username, g.end_time, g.result, s.ply / 2 + 1 as move_number, s.objective, s.start_cp, \
         case when exists (select 1 from scenario_runs r where r.scenario_id = s.id and r.status = 'passed') then 'passed' \
              when exists (select 1 from scenario_runs r where r.scenario_id = s.id and r.status = 'failed') then 'failed' \
              else 'none' end as best_status \
         from scenarios s join games g on g.id = s.game_id \
         where s.user_id = $1 order by g.end_time desc, s.ply",
    )
    .bind(user_id)
    .fetch_all(db)
    .await?;
    let groups = THEMES
        .iter()
        .filter_map(|theme| {
            let items: Vec<Item> = rows
                .iter()
                .filter(|r| r.theme == *theme)
                .map(|r| Item {
                    id: r.item.id,
                    game_id: r.item.game_id,
                    opp_username: r.item.opp_username.clone(),
                    end_time: r.item.end_time,
                    result: r.item.result.clone(),
                    move_number: r.item.move_number,
                    objective: r.item.objective.clone(),
                    start_cp: r.item.start_cp,
                    best_status: r.item.best_status.clone(),
                })
                .collect();
            (!items.is_empty()).then_some(Group {
                theme,
                title: title(theme),
                items,
            })
        })
        .collect();
    Ok(Groups { groups })
}
