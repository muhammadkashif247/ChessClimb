//! The json_schema documents sent with each structured kind (spec 03). Names are the mock's keys.
use serde_json::{json, Value};

/// Schema `move_explanation`: four short texts, each at most 200/300/300/160 characters.
pub fn move_explanation() -> Value {
    object(&[
        ("summary", json!({"type": "string"})),
        ("what_went_wrong", json!({"type": "string"})),
        ("better_idea", json!({"type": "string"})),
        ("habit_tip", json!({"type": "string"})),
    ])
}

/// Schema `scenario_debrief`.
pub fn scenario_debrief() -> Value {
    object(&[
        ("verdict", json!({"type": "string"})),
        ("key_moment", json!({"type": "string"})),
        ("tip", json!({"type": "string"})),
    ])
}

/// Schema `lesson`: sections with an optional FEN, and quiz items with UCI solutions.
pub fn lesson() -> Value {
    let section = object(&[
        ("heading", json!({"type": "string"})),
        ("body_md", json!({"type": "string"})),
        ("fen", json!({"type": ["string", "null"]})),
    ]);
    let quiz = object(&[
        ("fen", json!({"type": "string"})),
        ("prompt", json!({"type": "string"})),
        ("solution_uci", json!({"type": "array", "items": {"type": "string"}})),
        ("explanation", json!({"type": "string"})),
    ]);
    object(&[
        ("title", json!({"type": "string"})),
        ("summary", json!({"type": "string"})),
        ("sections", json!({"type": "array", "items": section})),
        ("quiz", json!({"type": "array", "items": quiz})),
    ])
}

/// A strict object schema: every property required, no extra keys.
fn object(props: &[(&str, Value)]) -> Value {
    let names: Vec<&str> = props.iter().map(|(name, _)| *name).collect();
    let properties: serde_json::Map<String, Value> =
        props.iter().map(|(name, schema)| ((*name).to_string(), schema.clone())).collect();
    json!({"type": "object", "properties": properties, "required": names, "additionalProperties": false})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_property_is_required() {
        for schema in [move_explanation(), scenario_debrief(), lesson()] {
            let props = schema["properties"].as_object().unwrap().len();
            assert_eq!(schema["required"].as_array().unwrap().len(), props);
            assert_eq!(schema["additionalProperties"], false);
        }
    }
}
