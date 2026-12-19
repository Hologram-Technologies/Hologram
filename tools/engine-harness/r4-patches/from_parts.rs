    /// Builds the compiler from the model's geometry as integers and a compiled `UORTK13` tokenizer,
    /// with the same admission and score scale as `new`, so no JSON is parsed here.
    /// `geometry` is, in order: vocab_size, hidden_size, num_hidden_layers, num_attention_heads,
    /// num_key_value_heads, head_dim, intermediate_size, rms_norm_eps in Q48, rope_theta,
    /// bos_token_id, eos_token_id.
    pub fn from_parts(
        repo_id: &str,
        geometry: &[u64; 11],
        tokenizer: HoloTok13,
    ) -> Result<Self, HoloKappaStoreError> {
        let [vocab_size, d_model, n_layers, n_heads, n_kv_heads, head_dim, intermediate_size, rms_eps_q48, rope_theta, bos, eos] = *geometry;
        let (vocab_size, d_model, n_layers, n_heads, n_kv_heads, head_dim, intermediate_size) = (
            vocab_size as usize, d_model as usize, n_layers as usize, n_heads as usize,
            n_kv_heads as usize, head_dim as usize, intermediate_size as usize,
        );
        let verdict = admit_holo_geometric_runtime(AttentionOrderCheck {
            hidden_dim: d_model as u64,
            num_q_heads: n_heads as u64,
            num_kv_heads: n_kv_heads as u64,
            head_dim: head_dim as u64,
            group_size: 32,
            q_norm_before_rope: true,
            k_norm_before_rope: true,
            float_ops_count: 0,
            dense_matmul_ops_count: 0,
            worker_rpc_dispatched: true,
            main_thread_wasm_call: false,
            hamming_shortlist_k: DEFAULT_SHORTLIST_K.min(vocab_size.max(1)) as u64,
            vocab_size: vocab_size as u64,
        });
        if verdict != HoloRuntimeVerdict::RuntimeAdmitted || n_layers == 0 || intermediate_size == 0 {
            return Err(HoloKappaStoreError::CorruptSafetensorsHeader(
                "geometry refused".to_string(),
            ));
        }
        let hd_denom = u128::from(head_dim.max(1) as u64);
        let score_scale_q30 = (((clz_newton_isqrt((1u128 << 62) / hd_denom) + 1) >> 1).max(1)) as i64;
        Ok(Self {
            repo_id: repo_id.trim().to_string(),
            vocab_size,
            d_model,
            n_layers,
            n_heads,
            n_kv_heads,
            head_dim,
            intermediate_size,
            max_seq: 1024,
            bos_token_id: bos as u32,
            eos_token_id: eos as u32,
            rms_eps_q48: rms_eps_q48.max(1) as i64,
            score_scale_q30,
            rope_theta: rope_theta.max(2),
            tokenizer,
            embed: None,
            vocab_sigs: Vec::new(),
            final_norm_q24: None,
            layers: (0..n_layers).map(|_| PartialHfLayer::default()).collect(),
        })
    }

