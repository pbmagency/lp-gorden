<?php

namespace App\Http\Controllers;

use App\Jobs\SendMetaAddToCart;
use App\Jobs\SendMetaPageView;
use App\Models\UserAnalytic;
use App\Services\AnalyticsMetricsService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AnalyticsController extends Controller
{
    private const DASHBOARD_CACHE_VERSION_KEY = 'analytics_dashboard_version';

    public function __construct(private readonly AnalyticsMetricsService $metrics) {}

    public function index(Request $request): Response
    {
        $validated = $request->validate([
            'range' => ['nullable', Rule::in(['7', '30', '90', '365'])],
        ]);
        $dateRange = $validated['range'] ?? '30';
        $startDate = Carbon::now()->subDays((int) $dateRange)->startOfDay();
        $endDate = Carbon::now()->endOfDay();

        // Cache dashboard data for 10 minutes to avoid re-running ~10 heavy queries
        $cacheVersion = Cache::get(self::DASHBOARD_CACHE_VERSION_KEY, 0);
        $cacheKey = "analytics_dashboard_v1_{$cacheVersion}_{$startDate->format('Y-m-d')}_{$endDate->format('Y-m-d')}";
        $data = Cache::remember($cacheKey, 10 * 60, function () use ($startDate, $endDate) {
            return [
                'stats' => $this->metrics->dashboardStats($startDate, $endDate),
                'chartData' => $this->getChartData($startDate, $endDate),
                'referralData' => $this->getReferralData($startDate, $endDate),
                'conversionFunnel' => $this->metrics->dashboardFunnel($startDate, $endDate),
                'capabilities' => $this->metrics->capabilities(),
            ];
        });

        return Inertia::render('admin/analytics', [
            ...$data,
            'dateRange' => $dateRange,
        ]);
    }

    public function track(Request $request): JsonResponse
    {
        return $this->storeEvent($request, $request->validate($this->trackingRules()), $request->session()->getId());
    }

    public function trackScalev(Request $request, string $landing = 'c5'): HttpResponse
    {
        [$page, $originKey] = match ($landing) {
            'c5' => ['/c5-lp', 'services.scalev_c5.origin'],
            'tirai-kantor' => ['/tirai-kantor', 'services.scalev_tirai_kantor.origin'],
            'tirai-kantor-2' => ['/tirai-kantor-2', 'services.scalev_tirai_kantor_2.origin'],
        };
        $origin = config($originKey);

        abort_unless($origin && $request->header('Origin') === $origin, 403);

        $headers = ['Access-Control-Allow-Origin' => $origin, 'Vary' => 'Origin'];
        if ($request->isMethod('OPTIONS')) {
            return response()->noContent(204, $headers + [
                'Access-Control-Allow-Methods' => 'POST',
                'Access-Control-Allow-Headers' => 'Content-Type',
                'Access-Control-Max-Age' => '600',
            ]);
        }

        $eventFields = [
            'event_id', 'type', 'depth', 'duration', 'is_initial', 'timestamp',
            'location', 'cta_zone', 'cta_name', 'text', 'destination', 'section', '_fbp', '_fbc',
        ];
        $rules = Arr::only($this->trackingRules(), [
            'referral_source', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
            ...array_map(fn (string $field) => 'event_data.'.$field, $eventFields),
        ]);
        $rules['session_id'] = ['required', 'uuid'];
        $rules['event_data'] = ['required', 'array:'.implode(',', $eventFields)];
        $rules['event_data.event_id'] = ['required', 'uuid'];
        $rules['event_type'] = ['required', Rule::in(['visit', 'scroll', 'engagement', 'section_view', 'cta_click', 'conversion'])];
        $rules['event_data.type'] = [
            'required_if:event_type,conversion,engagement',
            Rule::in($request->input('event_type') === 'conversion' ? ['wa_inquiry'] : ['dwell_ping']),
        ];

        $validator = validator($request->all(), $rules);
        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422, $headers);
        }

        $validated = $validator->validated();
        $validated['event_data']['page'] = $page;
        $validated['event_data']['landing_source'] = $page;

        return $this->storeEvent($request, $validated, $landing.':'.strtolower($validated['session_id']), $origin.$page)
            ->withHeaders($headers);
    }

    private function trackingRules(): array
    {
        return [
            'event_type' => ['required', Rule::in([
                'visit',
                'scroll',
                'engagement',
                'cta_click',
                'initiate_checkout',
                'conversion',
                'payment',
                'section_view',
            ])],
            'event_data' => ['nullable', 'array'],
            'event_data.event_id' => ['nullable', 'string', 'max:100'],
            'event_data.landing_source' => ['nullable', 'string', 'max:255'],
            'event_data.type' => ['nullable', 'string', 'max:100'],
            'event_data.depth' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'event_data.duration' => ['nullable', 'numeric', 'min:0'],
            'event_data.is_initial' => ['nullable', 'boolean'],
            'event_data.page' => ['nullable', 'string', 'max:2048'],
            'event_data.timestamp' => ['nullable', 'date'],
            'event_data.location' => ['nullable', 'string', 'max:100'],
            'event_data.cta_zone' => ['nullable', 'string', 'max:100'],
            'event_data.cta_name' => ['nullable', 'string', 'max:255'],
            'event_data.text' => ['nullable', 'string', 'max:255'],
            'event_data.destination' => ['nullable', 'string', 'max:2048'],
            'event_data.section' => ['nullable', 'string', 'max:100'],
            'event_data.package' => ['nullable', 'string', 'max:100'],
            'event_data.price' => ['nullable', 'numeric', 'min:0'],
            'event_data.payment_url' => ['nullable', 'string', 'max:2048'],
            'event_data.status' => ['nullable', 'string', 'max:50'],
            'event_data.amount' => ['nullable', 'numeric', 'min:0'],
            'event_data.currency' => ['nullable', 'string', 'size:3'],
            'event_data.meta_event' => ['nullable', 'string', 'max:100'],
            'event_data._fbp' => ['nullable', 'string', 'max:255'],
            'event_data._fbc' => ['nullable', 'string', 'max:255'],
            'event_data.order_id' => ['nullable', 'string', 'max:100'],
            'event_data.email' => ['nullable', 'email', 'max:255'],
            'event_data.phone' => ['nullable', 'string', 'max:50'],
            'event_data.name' => ['nullable', 'string', 'max:255'],
            'referral_source' => ['nullable', 'string', 'max:255'],
            'utm_source' => ['nullable', 'string', 'max:255'],
            'utm_medium' => ['nullable', 'string', 'max:255'],
            'utm_campaign' => ['nullable', 'string', 'max:255'],
            'utm_content' => ['nullable', 'string', 'max:255'],
            'utm_term' => ['nullable', 'string', 'max:255'],
        ];
    }

    private function storeEvent(Request $request, array $validated, string $sessionId, ?string $sourceUrl = null): JsonResponse
    {
        $eventData = $validated['event_data'] ?? [];
        $eventId = $eventData['event_id'] ?? null;

        if ($eventId && UserAnalytic::query()
            ->when($sourceUrl, fn ($query) => $query->where('session_id', $sessionId))
            ->where('event_data->event_id', $eventId)->exists()) {
            return response()->json(['success' => true, 'duplicate' => true]);
        }

        UserAnalytic::create([
            'session_id' => $sessionId,
            'event_type' => $validated['event_type'],
            'event_data' => $eventData,
            'referral_source' => $validated['referral_source'] ?? null,
            'utm_source' => $validated['utm_source'] ?? null,
            'utm_medium' => $validated['utm_medium'] ?? null,
            'utm_campaign' => $validated['utm_campaign'] ?? null,
            'utm_content' => $validated['utm_content'] ?? null,
            'utm_term' => $validated['utm_term'] ?? null,
            'ip_hash' => hash('sha256', $request->ip().config('app.key')),
            'user_agent' => $request->userAgent(),
            'user_id' => $sourceUrl ? null : $request->user()?->id,
            'created_at' => now(),
        ]);

        // Make newly tracked visits and funnel events visible on the next
        // admin dashboard request instead of serving stale data for 10 minutes.
        Cache::add(self::DASHBOARD_CACHE_VERSION_KEY, 0);
        Cache::increment(self::DASHBOARD_CACHE_VERSION_KEY);

        // Dispatch Meta CAPI calls to queue instead of blocking the response.
        // This reduces TTFB for the analytics track endpoint from ~200ms to <10ms.
        if ($eventId) {
            $eventType = $validated['event_type'];

            if ($eventType === 'visit') {
                Bus::dispatch(new SendMetaPageView(
                    $request->ip(),
                    $request->userAgent(),
                    $eventId,
                    $sourceUrl ?? $request->header('Referer', $request->url()),
                    $sourceUrl ? ($eventData['_fbp'] ?? null) : $request->cookie('_fbp'),
                    $sourceUrl ? ($eventData['_fbc'] ?? null) : $request->cookie('_fbc'),
                ));
            }

            if ($eventType === 'initiate_checkout') {
                Bus::dispatch(new SendMetaAddToCart($request->ip(), $request->userAgent(), $eventId, $request->header('Referer', $request->url()), $request->cookie('_fbp'), $request->cookie('_fbc'), $eventData));
            }
        }

        return response()->json(['success' => true]);
    }

    /**
     * Export analytics data as CSV — streams rows lazily to avoid memory spikes.
     */
    public function export(Request $request): StreamedResponse
    {
        $validated = $request->validate([
            'range' => ['nullable', Rule::in(['7', '30', '90', '365'])],
        ]);
        $dateRange = $validated['range'] ?? '30';
        $startDate = Carbon::now()->subDays((int) $dateRange)->startOfDay();

        return response()->stream(function () use ($startDate) {
            $file = fopen('php://output', 'w');
            fputcsv($file, ['Date', 'Event Type', 'Referral Source', 'Event Data', 'User ID']);

            // Use cursor() to stream rows one at a time instead of loading all into memory
            UserAnalytic::where('created_at', '>=', $startDate)
                ->latest('created_at')
                ->cursor()
                ->each(function ($row) use ($file) {
                    fputcsv($file, [
                        $row->created_at->format('Y-m-d H:i:s'),
                        $row->event_type,
                        $row->referral_source,
                        json_encode($row->event_data),
                        $row->user_id,
                    ]);
                });

            fclose($file);
        }, 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename=analytics-export.csv',
        ]);
    }

    public function getChartData(Carbon $startDate, Carbon $endDate)
    {
        $eventData = UserAnalytic::select(
            DB::raw('DATE(created_at) as date'),
            DB::raw('COUNT(DISTINCT session_id) as total'),
            'event_type'
        )
            ->whereBetween('created_at', [$startDate, $endDate])
            ->whereIn('event_type', ['visit', 'cta_click', 'payment'])
            ->groupBy(['date', 'event_type'])
            ->orderBy('date')
            ->get()
            ->groupBy('event_type');

        $engagedQuery = DB::table('user_analytics')
            ->select(
                DB::raw('DATE(created_at) as date'),
                DB::raw('COUNT(DISTINCT session_id) as total'),
            )
            ->whereBetween('created_at', [$startDate, $endDate]);
        $this->metrics->applyEngagedEventConditions($engagedQuery, $startDate, $endDate);

        $eventData->put('engagement', $engagedQuery
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date')
            ->get());

        $checkoutQuery = DB::table('user_analytics')
            ->select(
                DB::raw('DATE(created_at) as date'),
                DB::raw('COUNT(DISTINCT session_id) as total'),
            )
            ->whereBetween('created_at', [$startDate, $endDate]);
        $this->metrics->applyCheckoutEventConditions($checkoutQuery);

        $directCheckoutData = $checkoutQuery
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date')
            ->get();
        $eventData->put('direct_checkout', $directCheckoutData);

        $whatsAppLeadQuery = DB::table('user_analytics')
            ->select(
                DB::raw('DATE(created_at) as date'),
                DB::raw('COUNT(DISTINCT session_id) as total'),
            )
            ->whereBetween('created_at', [$startDate, $endDate]);
        $this->metrics->applyWhatsAppLeadEventConditions($whatsAppLeadQuery);

        $whatsAppLeadData = $whatsAppLeadQuery
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date')
            ->get();
        $eventData->put('whatsapp_lead', $whatsAppLeadData);

        $totalLeadData = $directCheckoutData
            ->concat($whatsAppLeadData)
            ->groupBy('date')
            ->map(fn ($rows, $date) => (object) [
                'date' => $date,
                'total' => $rows->sum('total'),
            ])
            ->sortBy('date')
            ->values();
        $eventData->put('total_lead', $totalLeadData);

        return $eventData;
    }

    public function getReferralData(Carbon $startDate, Carbon $endDate)
    {
        return UserAnalytic::select('referral_source', DB::raw('COUNT(DISTINCT session_id) as count'))
            ->where('event_type', 'visit')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->whereNotNull('referral_source')
            ->groupBy('referral_source')
            ->orderByDesc('count')
            ->limit(10)
            ->get();
    }
}
