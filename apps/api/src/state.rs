use std::sync::Arc;

use sqlx::PgPool;

use crate::{chesscom::ChessComClient, config::Config, engine::EnginePool, engine_check::EngineCheck, llm::LlmClient};

/// Shared application state. Cheap to clone: every field is a handle or an `Arc`.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub cfg: Arc<Config>,
    pub chesscom: ChessComClient,
    pub engine: Arc<EngineCheck>,
    pub engine_pool: EnginePool,
    pub llm: LlmClient,
}

impl AppState {
    pub fn new(db: PgPool, cfg: Config) -> Self {
        let chesscom = ChessComClient::new(&cfg.chesscom_base_url, &cfg.chesscom_user_agent);
        let engine_pool = EnginePool::new(&cfg.stockfish_path, cfg.engine_pool_size);
        let llm = LlmClient::new(db.clone(), &cfg);
        Self {
            db,
            cfg: Arc::new(cfg),
            chesscom,
            engine: Arc::new(EngineCheck::default()),
            engine_pool,
            llm,
        }
    }
}
