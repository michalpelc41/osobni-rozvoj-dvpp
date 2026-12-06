import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// The inspiration discovery feature has been retired.
Deno.serve(() => new Response(null, {
  status: 410,
  headers: {'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store'},
}));
