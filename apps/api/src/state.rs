use std::sync::Arc;

use sqlx::PgPool;

use crate::{chesscom::ChessComClient, config::Config, engine_check::EngineCheck};

/// Shared application state. Cheap to clone: every field is a handle or an `Arc`.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub cfg: Arc<Config>,
    pub chesscom: ChessComClient,
    pub engine: Arc<EngineCheck>,
}

impl AppState {
    pub fn new(db: PgPool, cfg: Config) -> Self {
        let chesscom = ChessComClient::new(&cfg.chesscom_base_url, &cfg.chesscom_user_agent);
        Self {
            db,
            cfg: Arc::new(cfg),
            chesscom,
            engine: Arc::new(EngineCheck::default()),
        }
    }
}
