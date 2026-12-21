<?php
/**
 * OILMAP - Proxy GetFeatureInfo ke GeoServer
 * Lokasi: C:\xampp\htdocs\OILMAP\api\geoserver-proxy.php
 *
 * Hanya meneruskan GetFeatureInfo untuk tiga layer OILMAP.
 * Alamat tujuan ditulis tetap di sini, tidak bisa diubah dari browser.
 */

const GEOSERVER_URL = 'http://localhost:8080/geoserver/oilmap/wms';
const ALLOWED_LAYERS = [
    'oilmap:refinery_2020',
    'oilmap:refinery_2021',
    'oilmap:refinery_2022',
];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function fail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['error' => $message]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    fail(405, 'Hanya metode GET yang diizinkan.');
}

// Nama parameter WMS tidak peka huruf besar/kecil
$input = array_change_key_case($_GET, CASE_LOWER);

function param(string $name): string
{
    global $input;
    $value = $input[$name] ?? '';
    return is_string($value) ? $value : '';
}

function intParam(string $name, int $min, int $max): int
{
    $value = filter_var(param($name), FILTER_VALIDATE_INT, [
        'options' => ['min_range' => $min, 'max_range' => $max],
    ]);
    if ($value === false) {
        fail(400, "Parameter '$name' tidak valid.");
    }
    return $value;
}

// ---------- Validasi ----------
if (strtoupper(param('service')) !== 'WMS' || strcasecmp(param('request'), 'GetFeatureInfo') !== 0) {
    fail(400, 'Hanya permintaan WMS GetFeatureInfo yang diizinkan.');
}

$version = param('version');
if (!in_array($version, ['1.1.0', '1.1.1', '1.3.0'], true)) {
    fail(400, 'Versi WMS tidak didukung.');
}

$layer = param('layers');
if (!in_array($layer, ALLOWED_LAYERS, true) || param('query_layers') !== $layer) {
    fail(400, 'Layer tidak diizinkan.');
}

// WMS 1.3.0 memakai CRS dan I/J; versi 1.1.x memakai SRS dan X/Y
$is13 = $version === '1.3.0';
$crsKey = $is13 ? 'crs' : 'srs';
$xKey = $is13 ? 'i' : 'x';
$yKey = $is13 ? 'j' : 'y';

if (param($crsKey) !== 'EPSG:3857') {
    fail(400, 'Sistem koordinat harus EPSG:3857.');
}

$bbox = explode(',', param('bbox'));
if (count($bbox) !== 4 || count(array_filter($bbox, 'is_numeric')) !== 4) {
    fail(400, "Parameter 'bbox' tidak valid.");
}

$width = intParam('width', 1, 4096);
$height = intParam('height', 1, 4096);

// ---------- Susun ulang hanya parameter yang diperlukan ----------
$query = [
    'service'       => 'WMS',
    'version'       => $version,
    'request'       => 'GetFeatureInfo',
    'layers'        => $layer,
    'query_layers'  => $layer,
    'styles'        => '',
    $crsKey         => 'EPSG:3857',
    'bbox'          => implode(',', $bbox),
    'width'         => $width,
    'height'        => $height,
    $xKey           => intParam($xKey, 0, $width),
    $yKey           => intParam($yKey, 0, $height),
    'format'        => 'image/png',
    'info_format'   => 'application/json',
    'feature_count' => intParam('feature_count', 1, 10),
    'buffer'        => 10, // toleransi klik dalam piksel
];

// ---------- Teruskan ke GeoServer ----------
if (!function_exists('curl_init')) {
    fail(500, 'Ekstensi cURL PHP belum aktif (aktifkan extension=curl di php.ini).');
}

$curl = curl_init(GEOSERVER_URL . '?' . http_build_query($query));
curl_setopt_array($curl, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT        => 15,
    CURLOPT_PROXY          => '', // koneksi lokal, tanpa proxy
]);
$body = curl_exec($curl);
$status = curl_getinfo($curl, CURLINFO_HTTP_CODE);

if ($body === false) {
    error_log('OILMAP proxy: ' . curl_error($curl));
    fail(502, 'GeoServer tidak dapat diakses. Pastikan GeoServer berjalan di port 8080.');
}

// Kesalahan WMS dikirim GeoServer sebagai XML, sering dengan status 200
$data = json_decode($body);
if ($status !== 200 || !isset($data->features)) {
    error_log("OILMAP proxy: HTTP $status " . substr($body, 0, 500));
    fail(502, "GeoServer menolak permintaan (HTTP $status). Periksa nama layer di GeoServer.");
}

echo $body;