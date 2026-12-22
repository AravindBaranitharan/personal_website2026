import { integrationsStatus } from "@/lib/admin/data";
import { guard, serverError } from "@/lib/admin/http";
import { adminHomePath, apiTokenConfigured, cronConfigured, requestOrigin } from "@/lib/admin/integrations";
import { countSubscriptions, vapidDetails } from "@/lib/admin/push";
import { TIMEZONE } from "@/lib/admin/time";

/**
 * Connector details for the Settings panel: status of each integration plus the token-bearing calendar and MCP
 * URLs. Owner session only; these values are never baked into the client bundle.
 */
export async function GET(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  try {
    const origin = requestOrigin(request);
    const token = apiTokenConfigured() ? process.env.ADMIN_API_TOKEN! : null;
    const devices = vapidDetails() ? await countSubscriptions(g.sql) : 0;

    const calendarUrl = token ? `${origin}/api/admin/calendar?token=${encodeURIComponent(token)}` : null;
    const webcalUrl = calendarUrl?.replace(/^https?:/, "webcal:") ?? null;
    const mcpUrl = `${origin}/api/admin/mcp`;

    return Response.json(
      {
        success: true,
        status: { ...integrationsStatus(), cron: cronConfigured() },
        timezone: TIMEZONE,
        origin,
        homePath: adminHomePath(origin),
        push: { publicKey: vapidDetails()?.publicKey ?? null, devices },
        schedules: [
          { name: "admin-digest", path: "/api/admin/cron/digest", cron: "30 6 * * *", timezone: "Asia/Kolkata", label: "Morning digest, daily around 06:30" },
          { name: "admin-remind", path: "/api/admin/cron/remind", cron: "*/15 * * * *", timezone: "Asia/Kolkata", label: "Reminder check, every 15 minutes" },
        ],
        calendar: calendarUrl
          ? { url: calendarUrl, webcal: webcalUrl, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl!)}` }
          : null,
        mcp: token
          ? {
              url: mcpUrl,
              token,
              connectorUrl: `${mcpUrl}?token=${encodeURIComponent(token)}`,
              command: `claude mcp add --transport http routine ${mcpUrl} --header "Authorization: Bearer ${token}"`,
            }
          : { url: mcpUrl, token: null, connectorUrl: null, command: null },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return serverError("Integrations failed", err);
  }
}
