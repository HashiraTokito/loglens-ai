import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from drain_parser import compress_logs, mask_line


def test_mask_line_strips_runtime_variables():
    raw = "2026-12-24T23:55:01Z ERROR HikariPool-1 ip=10.0.4.21 req_xmas101 timed out after 30000ms"
    masked = mask_line(raw)
    assert "<TIMESTAMP>" in masked
    assert "<IP>" in masked
    assert "<ID>" in masked
    assert "<METRIC>" in masked


def test_compress_logs_achieves_high_token_reduction_on_outage():
    lines = [
        f"2026-12-24T23:55:{i:02d}Z ERROR HikariPool-1 - Connection is not available, request timed out after 30000ms txn_ord{500 + i} ip=10.0.4.{10 + i}"
        for i in range(40)
    ]
    result = compress_logs("\n".join(lines))
    assert result["raw_lines"] == 40
    assert result["unique_templates"] == 1
    assert result["error_count"] == 40
    assert result["is_healthy"] is False
    assert result["token_savings_percent"] >= 70.0


def test_healthy_logs_trigger_zero_cost_skip_flag():
    lines = [
        f"2026-12-25T10:00:{i:02d}Z INFO StorefrontEdge req_ok{100 + i} - GET /winter-catalog 200 OK latency=42ms ip=192.168.1.{i + 1}"
        for i in range(20)
    ]
    result = compress_logs("\n".join(lines))
    assert result["raw_lines"] == 20
    assert result["error_count"] == 0
    assert result["warn_count"] == 0
    assert result["is_healthy"] is True


def test_empty_log_input_handled_safely():
    result = compress_logs("   \n\n  ")
    assert result["raw_lines"] == 0
    assert result["unique_templates"] == 0
    assert result["is_healthy"] is True
