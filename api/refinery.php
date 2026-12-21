
<?php

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/../config/database.php';

try {
    $pdo = getDatabaseConnection();
    $method = $_SERVER['REQUEST_METHOD'];

    // ==========================================
    // READ DATA (GET)
    // ==========================================
    if ($method === 'GET') {

        $sql = "SELECT
                    id,
                    nama_kilang,
                    provinsi,
                    kabupaten,
                    latitude,
                    longitude,
                    kapasitas_bpsd,
                    produksi_lpg_ton,
                    CAST(tahun AS CHAR) AS tahun,
                    sumber_data
                FROM refinery_temporal";

        $params = [];

        if (isset($_GET['id'])) {
            $sql .= " WHERE id = ?";
            $params[] = (int) $_GET['id'];
        }

        $sql .= " ORDER BY tahun, nama_kilang";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $data = $stmt->fetchAll();

        echo json_encode([
            'success' => true,
            'total' => count($data),
            'data' => $data
        ]);

        exit;
    }

    // ==========================================
    // UPDATE DATA (PUT)
    // ==========================================
    if ($method === 'PUT') {

        $input = json_decode(
            file_get_contents('php://input'),
            true
        );

        if (!$input || empty($input['id'])) {
            http_response_code(400);
            throw new Exception('ID data tidak valid.');
        }

        $required = [
            'nama_kilang',
            'tahun'
        ];

        foreach ($required as $field) {
            if (
                !isset($input[$field]) ||
                trim((string) $input[$field]) === ''
            ) {
                http_response_code(400);
                throw new Exception("Field $field wajib diisi.");
            }
        }

        $latitude = $input['latitude'] ?? null;
        $longitude = $input['longitude'] ?? null;

        if (($latitude === null) !== ($longitude === null)) {
            http_response_code(400);
            throw new Exception(
                'Latitude dan longitude harus diisi bersamaan.'
            );
        }

        if ($latitude !== null) {

            if (
                !is_numeric($latitude) ||
                !is_numeric($longitude) ||
                $latitude < -90 ||
                $latitude > 90 ||
                $longitude < -180 ||
                $longitude > 180
            ) {
                http_response_code(400);
                throw new Exception('Koordinat tidak valid.');
            }
        }

        $produksi = $input['produksi_lpg_ton'] ?? null;

        if ($produksi !== null && $produksi !== '') {
            if (!is_numeric($produksi) || $produksi < 0) {
                http_response_code(400);
                throw new Exception(
                    'Produksi LPG harus berupa angka positif atau kosong.'
                );
            }
        } else {
            $produksi = null;
        }

        $kapasitas = $input['kapasitas_bpsd'] ?? null;

        if ($kapasitas === '') {
            $kapasitas = null;
        }

        $sql = "UPDATE refinery_temporal SET
                    nama_kilang = :nama,
                    provinsi = :provinsi,
                    kabupaten = :kabupaten,
                    latitude = :latitude,
                    longitude = :longitude,

                    lokasi = CASE
                        WHEN :lat_check IS NULL
                          OR :lon_check IS NULL
                        THEN NULL
                        ELSE ST_GeomFromText(
                            CONCAT(
                                'POINT(',
                                :lon_geom,
                                ' ',
                                :lat_geom,
                                ')'
                            ),
                            4326
                        )
                    END,

                    kapasitas_bpsd = :kapasitas,
                    produksi_lpg_ton = :produksi,
                    tahun = :tahun,
                    sumber_data = :sumber

                WHERE id = :id";

        $stmt = $pdo->prepare($sql);

        $stmt->execute([
            ':nama' => trim($input['nama_kilang']),
            ':provinsi' => $input['provinsi'] ?? null,
            ':kabupaten' => $input['kabupaten'] ?? null,

            ':latitude' => $latitude,
            ':longitude' => $longitude,

            ':lat_check' => $latitude,
            ':lon_check' => $longitude,
            ':lon_geom' => $longitude,
            ':lat_geom' => $latitude,

            ':kapasitas' => $kapasitas,
            ':produksi' => $produksi,

            ':tahun' => $input['tahun'],
            ':sumber' => $input['sumber_data'] ?? null,
            ':id' => (int) $input['id']
        ]);

        echo json_encode([
            'success' => true,
            'message' => 'Data berhasil diperbarui.'
        ]);

        exit;
    }

    // ==========================================
    // DELETE DATA (DELETE)
    // ==========================================
    if ($method === 'DELETE') {

        $input = json_decode(
            file_get_contents('php://input'),
            true
        );

        if (empty($input['id'])) {
            http_response_code(400);
            throw new Exception('ID data tidak valid.');
        }

        $stmt = $pdo->prepare(
            "DELETE FROM refinery_temporal WHERE id = ?"
        );

        $stmt->execute([
            (int) $input['id']
        ]);

        if ($stmt->rowCount() === 0) {
            http_response_code(404);
            throw new Exception('Data tidak ditemukan.');
        }

        echo json_encode([
            'success' => true,
            'message' => 'Data berhasil dihapus.'
        ]);

        exit;
    }

    // ==========================================
    // METHOD NOT ALLOWED
    // ==========================================
    http_response_code(405);

    echo json_encode([
        'success' => false,
        'message' => 'Metode request tidak diizinkan.'
    ]);

} catch (Throwable $e) {

    if (http_response_code() < 400) {
        http_response_code(500);
    }

    echo json_encode([
        'success' => false,
        'message' => $e->getMessage()
    ]);
}
