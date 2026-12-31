use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Unit {
    #[serde(rename = "type")]
    pub r#type: String,
    pub count: u64,
    pub hp: f64,
    pub defense: f64,
    pub attack: f64,
    #[serde(default)]
    pub wound: f64,
}

#[derive(Deserialize)]
pub struct BattleRequest {
    pub a: Vec<Unit>,
    pub b: Vec<Unit>,
    #[serde(default = "default_max_rounds", rename = "maxRounds")]
    pub max_rounds: usize,
    #[serde(default = "one", rename = "factorA")]
    pub factor_a: f64,
    #[serde(default = "one", rename = "factorB")]
    pub factor_b: f64,
    #[serde(default, rename = "towerA")]
    pub tower_a: f64,
    #[serde(default, rename = "towerB")]
    pub tower_b: f64,
}

fn default_max_rounds() -> usize {
    100
}
fn one() -> f64 {
    1.0
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Round {
    number: usize,
    a: Vec<Unit>,
    b: Vec<Unit>,
    attack_a: f64,
    attack_b: f64,
    losses_a: Vec<u64>,
    losses_b: Vec<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BattleResult {
    pub a: Vec<Unit>,
    pub b: Vec<Unit>,
    pub winner: &'static str,
    pub rounds: Vec<Round>,
    pub losses_a: Vec<u64>,
    pub losses_b: Vec<u64>,
}

fn size(army: &[Unit]) -> u64 {
    army.iter().map(|unit| unit.count).sum()
}

fn validate(army: &[Unit]) -> Result<(), String> {
    let mut types = HashSet::new();
    for unit in army {
        if !types.insert(&unit.r#type) {
            return Err("Объедините однотипные отряды".into());
        }
        if unit.r#type.is_empty()
            || !unit.hp.is_finite()
            || unit.hp <= 0.0
            || !unit.defense.is_finite()
            || !(0.0..100.0).contains(&unit.defense)
            || !unit.attack.is_finite()
            || unit.attack < 0.0
            || !unit.wound.is_finite()
            || unit.wound < 0.0
            || unit.wound >= unit.hp
            || (unit.count == 0 && unit.wound > 0.0)
        {
            return Err(format!("Некорректные данные отряда {}", unit.r#type));
        }
    }
    Ok(())
}

fn prey(kind: &str) -> Option<&'static str> {
    match kind {
        "warrior" => Some("archer"),
        "horseman" => Some("warrior"),
        "flying" => Some("horseman"),
        "archer" => Some("flying"),
        _ => None,
    }
}

fn strike(army: &[Unit], factor: f64, tower: f64) -> (f64, HashMap<&'static str, f64>) {
    let mut total = tower;
    let mut extra = HashMap::new();
    for unit in army {
        let power = unit.count as f64 * unit.attack * factor;
        total += power;
        if let Some(target) = prey(&unit.r#type) {
            extra.insert(target, power);
        }
    }
    (total, extra)
}

fn hit(unit: &mut Unit, raw: f64) -> f64 {
    let scale = 1.0 - unit.defense / 100.0;
    let damage = unit.wound + raw * scale;
    let killed = ((damage + 1e-9) / unit.hp).floor().min(unit.count as f64) as u64;
    unit.count -= killed;
    let remaining = (damage - killed as f64 * unit.hp).max(0.0);
    unit.wound = if unit.count > 0 { remaining } else { 0.0 };
    if unit.count > 0 {
        0.0
    } else {
        remaining / scale
    }
}

fn receive(army: &[Unit], attack: &(f64, HashMap<&'static str, f64>)) -> Vec<Unit> {
    let mut units = army.to_vec();
    let mut pool = attack.0;
    while pool > 1e-9 && size(&units) > 0 {
        let count = size(&units) as f64;
        let mut excess = 0.0;
        for unit in &mut units {
            let unit_count = unit.count;
            if unit_count > 0 {
                excess += hit(unit, pool * unit_count as f64 / count);
            }
        }
        pool = excess;
    }
    for unit in &mut units {
        if unit.count > 0 {
            if let Some(power) = attack.1.get(unit.r#type.as_str()) {
                hit(unit, *power);
            }
        }
    }
    units
}

fn losses(before: &[Unit], after: &[Unit]) -> Vec<u64> {
    before
        .iter()
        .zip(after)
        .map(|(old, new)| old.count - new.count)
        .collect()
}

pub fn simulate(request: BattleRequest) -> Result<BattleResult, String> {
    validate(&request.a)?;
    validate(&request.b)?;
    if request.max_rounds == 0 || request.max_rounds > 100 {
        return Err("Некорректный лимит раундов".into());
    }
    if [
        request.factor_a,
        request.factor_b,
        request.tower_a,
        request.tower_b,
    ]
    .iter()
    .any(|value| !value.is_finite() || *value < 0.0)
    {
        return Err("Недопустимый множитель атаки или урон башен".into());
    }
    let mut a = request.a.clone();
    let mut b = request.b.clone();
    let mut rounds = Vec::new();
    while rounds.len() < request.max_rounds && size(&a) > 0 && size(&b) > 0 {
        let attack_a = strike(&a, request.factor_a, request.tower_a);
        let attack_b = strike(&b, request.factor_b, request.tower_b);
        if !attack_a.0.is_finite() || !attack_b.0.is_finite() {
            return Err("Слишком большая атака".into());
        }
        let next_a = receive(&a, &attack_b);
        let next_b = receive(&b, &attack_a);
        rounds.push(Round {
            number: rounds.len() + 1,
            a: next_a.clone(),
            b: next_b.clone(),
            attack_a: attack_a.0,
            attack_b: attack_b.0,
            losses_a: losses(&a, &next_a),
            losses_b: losses(&b, &next_b),
        });
        a = next_a;
        b = next_b;
    }
    let winner = if size(&a) > 0 && size(&b) == 0 {
        "a"
    } else if size(&b) > 0 && size(&a) == 0 {
        "b"
    } else {
        "draw"
    };
    Ok(BattleResult {
        losses_a: losses(&request.a, &a),
        losses_b: losses(&request.b, &b),
        a,
        b,
        winner,
        rounds,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unit(kind: &str, count: u64, hp: f64, attack: f64, defense: f64) -> Unit {
        Unit {
            r#type: kind.into(),
            count,
            hp,
            attack,
            defense,
            wound: 0.0,
        }
    }

    #[test]
    fn matches_reference_round_and_draw() {
        let result = simulate(BattleRequest {
            a: vec![
                unit("porter", 100, 20.0, 0.0, 25.0),
                unit("warrior", 50, 30.0, 10.0, 25.0),
            ],
            b: vec![
                unit("guardian", 80, 25.0, 5.0, 0.0),
                unit("scout", 40, 10.0, 0.0, 0.0),
            ],
            max_rounds: 1,
            factor_a: 1.0,
            factor_b: 1.0,
            tower_a: 0.0,
            tower_b: 0.0,
        })
        .unwrap();
        assert_eq!(
            result.a.iter().map(|u| u.count).collect::<Vec<_>>(),
            vec![90, 47]
        );
        assert_eq!(
            result.b.iter().map(|u| u.count).collect::<Vec<_>>(),
            vec![67, 24]
        );
        let draw = simulate(BattleRequest {
            a: vec![unit("guard", 1, 10.0, 10.0, 0.0)],
            b: vec![unit("guard", 1, 10.0, 10.0, 0.0)],
            max_rounds: 100,
            factor_a: 1.0,
            factor_b: 1.0,
            tower_a: 0.0,
            tower_b: 0.0,
        })
        .unwrap();
        assert_eq!(draw.winner, "draw");
        assert_eq!(draw.rounds.len(), 1);
    }
}
