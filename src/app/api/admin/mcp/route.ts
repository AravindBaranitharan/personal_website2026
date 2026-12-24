import { createMcpHandler } from "mcp-handler";
import { hasApiToken } from "@/lib/admin/auth";
import { MCP_INSTRUCTIONS, registerRoutineTools } from "@/lib/admin/mcp";

/**
 * MCP server (Streamable HTTP, stateless) for the routine tracker.
 *   claude mcp add --transport http routine https://admin.<domain>/api/admin/mcp --header "Authorization: Bearer $ADMIN_API_TOKEN"
 * Auth is ADMIN_API_TOKEN as a bearer token only: a token in the URL would end up in logs and history.
 */
const handler = createMcpHandler(registerRoutineTools, {
  serverInfo: { name: "aravind-routine", version: "1.0.0" },
  instructions: MCP_INSTRUCTIONS,
});

async function authed(request: Request) {
  if (!(await hasApiToken(request))) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized: send Authorization: Bearer <ADMIN_API_TOKEN>." }, id: null },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="aravind-routine"', "Cache-Control": "no-store" } },
    );
  }
  return handler(request);
}

export { authed as DELETE, authed as GET, authed as POST };
