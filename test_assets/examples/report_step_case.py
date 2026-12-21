"""Single-file author example for Worksheet-1 report rows."""
TEST_CASE = {
    "schema_version": 1,
    "modify_from": None,
    "change_summary": ["Use run(ctx) and report HTTP status as a checkpoint."],
    "modified_at": "2026-12-21T14:55:44.375029+08:00",
    'created_at': "2026-10-28T04:05:09.560Z",
    'name': 'Example - Service Root response',
    'description': 'Verify the Service Root response status using Task connection settings.',
    'automation': 'automatic',
    'test_method': [{
        'step_number': 1,
        'step': 'GET /redfish/v1/',
        'checkpoints': {'http_status': {'expected': 'HTTP status equals 200'}},
    }],
    'parameters': {},
}


def run(ctx):
    with ctx.step(1) as step:
        response = step.redfish.get('/redfish/v1/')
        step.operation_result(actual={'status': response.status})
        step.checkpoint('http_status', 'PASS' if response.status == 200 else 'FAIL',
                        expected=200, actual=response.status)
