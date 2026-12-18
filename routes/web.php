<?php

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\LabsController;
use Illuminate\Support\Facades\Route;

// ── Public landing page ───────────────────────────────────────────────────────
Route::inertia('/', 'GordenLanding')->name('home');
Route::inertia('/c1-lp', 'cycle1/c1-lp')->name('cycle1.landing');
Route::inertia('/c2-lp', 'cycle2/c2-lp')->name('cycle2.landing');
Route::inertia('/c3-lp', 'cycle3/c3-lp')->name('cycle3.landing');
Route::inertia('/c4-lp', 'GordenWallpaperSoloLanding')->name('cycle4.landing');
// ── Cycle 4 Test Social Proof ─────────────────────
// Route::inertia('/c4-sp-1', 'cycle4/sp-test-1')->name('cycle4.sp.v1');
// Route::inertia('/c4-sp-2', 'cycle4/sp-test-2')->name('cycle4.sp.v2');
// Route::inertia('/c5-hero', 'cycle5/hero-test')->name('cycle5.hero.test');
// Route::inertia('/c6-angle', 'cycle6/angle-1')->name('cycle6.angle.v1');
// Route::inertia('/c6-angle-2', 'cycle6/angle-2')->name('cycle6.angle.v2');
// Route::inertia('/c7-angle-1', 'cycle7/angle-1')->name('cycle7.angle.v1');
// Route::inertia('/c7-angle-2', 'cycle7/angle-2')->name('cycle7.angle.v2');
// Route::inertia('/c7-angle-3', 'cycle7/angle-3')->name('cycle7.angle.v3');
// Route::inertia('/c8-angle-1', 'cycle8/angle-1')->name('cycle8.angle.v1');
// Route::inertia('/bio-ig-toefl-hack', 'cycle7/angle-1')->name('home2');
// Route::inertia('/toefl-hack', 'cycle7/angle-1')->name('home3');
// Route::inertia('/e-course-toefl-hack', 'cycle7/angle-3')->name('home4');

// ── Analytics tracking endpoint (public, uses session CSRF) ──────────────────
// Rate limit: 60 requests per minute per IP to prevent abuse
Route::post('/analytics/track', [AnalyticsController::class, 'track'])
    ->middleware('throttle:60,1')
    ->name('analytics.track');

Route::match(['OPTIONS', 'POST'], '/analytics/c5-track', [AnalyticsController::class, 'trackScalev'])
    ->withoutMiddleware('web')
    ->middleware('throttle:60,1,scalev-c5:')
    ->name('analytics.scalev');

Route::match(['OPTIONS', 'POST'], '/analytics/tirai-kantor-track', [AnalyticsController::class, 'trackScalev'])
    ->defaults('landing', 'tirai-kantor')
    ->withoutMiddleware('web')
    ->middleware('throttle:60,1,scalev-tirai-kantor:')
    ->name('analytics.scalev.tirai-kantor');

Route::match(['OPTIONS', 'POST'], '/analytics/tirai-kantor-2-track', [AnalyticsController::class, 'trackScalev'])
    ->defaults('landing', 'tirai-kantor-2')
    ->withoutMiddleware('web')
    ->middleware('throttle:60,1,scalev-tirai-kantor-2:')
    ->name('analytics.scalev.tirai-kantor-2');

// ── Authenticated routes ──────────────────────────────────────────────────────
Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'dashboard')->name('dashboard');
});

Route::inertia('/c3-problem', 'cycle3/agitation-test')->name('cycle3.agitation');

// ── Admin routes ──────────────────────────────────────────────────────────────
Route::middleware(['auth', 'verified', 'admin'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/', [AnalyticsController::class, 'index'])->name('analytics');
    Route::get('/export', [AnalyticsController::class, 'export'])->name('analytics.export');

    Route::get('/labs', [LabsController::class, 'index'])->name('labs');
    Route::post('/labs/clear-cache', [LabsController::class, 'clearCache'])->name('labs.clear-cache');
});

require __DIR__ . '/settings.php';

// Public API Feed for Centralized Ops Board
Route::get('/api/analytics/feed', [\App\Http\Controllers\Api\AnalyticsFeedController::class, 'feed'])->name('api.analytics.feed');
