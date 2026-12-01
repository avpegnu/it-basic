# Personal Tools

Trang tiện ích độc lập với phần kiến thức của repo. HTML/CSS/JavaScript thuần, không cần cài package hoặc build.

- Trang chủ: `/personal-tools/` (`personal-tools/index.html`) — 12 công cụ.
- So sánh văn bản / JSON: `/personal-tools/diff/`.
- JSON → bảng: `/personal-tools/json-table/`.
- Chỉnh văn bản nhanh: `/personal-tools/text-clean/`.
- Timestamp & múi giờ: `/personal-tools/timestamp/`.
- Phân tích URL: `/personal-tools/url/`.
- Nén & đổi ảnh hàng loạt: `/personal-tools/image-batch/`.
- Chỉnh sửa ảnh: `/personal-tools/image-editor/`.
- Công cụ QR: `/personal-tools/qr/` (`personal-tools/qr/index.html`).
- Ảnh → Văn bản: `/personal-tools/ocr/`.
- Ảnh → PDF: `/personal-tools/image-pdf/`.
- Format & Preview: `/personal-tools/format/`.
- Chuyển đổi dữ liệu: `/personal-tools/convert/`.
- Xem tại máy: chạy `python3 -m http.server 8000` từ thư mục gốc repo, rồi mở `http://localhost:8000/personal-tools/`.
- Có thể mở trực tiếp `personal-tools/index.html`. Trên trình duyệt không hỗ trợ worker qua `file://`, công cụ đọc QR dùng luồng chính.
- Riêng OCR cần HTTP/HTTPS hoặc localhost vì sử dụng Web Worker và WebAssembly.

## Sáu tiện ích dữ liệu và ảnh

Các tiện ích này thuộc riêng Personal Tools của IT Basic, không phải kiến thức dùng chung với AV Lore. Không thêm dependency/build vào repo; chỉ dùng JavaScript trình duyệt và thư viện số JSON đã có. Dữ liệu không được lưu lịch sử hay gửi lên mạng. Ô nhập văn bản hỗ trợ file UTF-8 và thả file, tối đa 1 MB; kết quả cũ bị vô hiệu khi đổi dữ liệu hoặc thiết lập.

### So sánh văn bản / JSON

- So sánh theo dòng, hiển thị số dòng trước/sau và loại thêm/xóa/giữ. CRLF và LF tương đương; dòng rỗng cuối file vẫn có ý nghĩa.
- JSON chuẩn hóa khoảng trắng và giá trị số, mặc định bỏ qua thứ tự key; giữ thứ tự mảng. Số lớn, số thập phân và số mũ được so sánh chính xác, không chuyển sang `Number`. Ví dụ `1`, `1.0`, `10e-1` tương đương; hai ID ngoài giới hạn số nguyên an toàn vẫn phân biệt được. Tắt bỏ qua thứ tự key giữ cả thứ tự key dạng số.
- JSON parser giữ `__proto__` như key dữ liệu riêng, từ chối key trùng (kể cả escape khác nhau), tối đa 100 cấp và 50.000 giá trị.
- Thuật toán Myers tạo edit script ngắn nhất, chạy trong Worker có thể hủy. Giới hạn 1 MB mỗi bên, tổng 20.000 dòng và ngân sách 2 triệu bước/bản ghi; nếu vượt giới hạn sẽ báo chia nhỏ dữ liệu, không thay bằng kết quả xấp xỉ.
- Nếu môi trường chặn Worker (như một số trình duyệt khi mở `file://`), dùng luồng chính cho tổng đầu vào tối đa 64.000 ký tự và ngân sách nhỏ hơn; dữ liệu lớn cần HTTP/HTTPS/localhost.
- Lọc dòng thay đổi; phân trang 200 dòng. Tải TXT luôn chứa toàn bộ kết quả, dấu `+`/`-`/khoảng trắng đầu dòng biểu thị thêm/xóa/giữ; đây là báo cáo so sánh, không phải patch để áp dụng bằng Git.

### JSON → bảng

- Nhận mảng object, hợp nhất cột; hiển thị chính xác lexeme số gốc (ví dụ `2.370`), object/array lồng dưới dạng JSON. `null` hiển thị `null`, key thiếu là ô trống.
- Tìm trên mọi cột, sắp xếp dạng văn bản theo tiếng Việt (không làm tròn hoặc tự nhận dạng chuỗi thành số), phân trang 100 hàng. Tạo bảng mới sẽ xóa bộ lọc tìm kiếm cũ.
- Tối đa 1 MB, 10.000 hàng, 100 cột, 200.000 ô; giới hạn parser JSON 100 cấp/50.000 giá trị cũng áp dụng. Mảng rỗng vẫn xem được; bảng không có cột không xuất CSV.
- CSV chứa toàn bộ hàng đã lọc theo thứ tự sắp xếp, dùng UTF-8 BOM, CRLF, quote/escape đúng ô có dấu phẩy, nháy và xuống dòng. Mặc định thêm nháy đơn trước ô có thể là công thức bảng tính, kể cả header; có tùy chọn xuất nguyên giá trị nếu người dùng cần.

### Chỉnh văn bản nhanh

- Pipeline rõ thứ tự: trim từng dòng → bỏ dòng trống → loại dòng trùng phân biệt hoa/thường, giữ lần đầu → đổi hoa/thường tiếng Việt → sort tiếng Việt. Có thể bật/tắt từng bước; CRLF chuẩn hóa thành LF.
- Không chuẩn hóa Unicode hoặc tự gộp khoảng trắng trong dòng. Đếm ký tự theo Unicode code point (không phải grapheme), kể cả xuống dòng. Tối đa 1 MB, sao chép/tải TXT hoặc dùng kết quả làm đầu vào.

### Timestamp & múi giờ

- Chọn rõ Unix giây (tối đa 3 chữ số thập phân), Unix mili giây (số nguyên), hoặc ISO `YYYY-MM-DDTHH:mm[:ss[.SSS]]Z/±HH:mm`. Không đoán đơn vị theo độ dài và không đoán múi giờ cho chuỗi thiếu offset.
- Kiểm tra ngày, năm nhuận, giờ và offset; từ chối ngày tự rollover. Hỗ trợ epoch âm, năm 0000–0099 đúng nghĩa và toàn bộ phạm vi Date cho Unix.
- Trả Unix giây chính xác tới mili giây, Unix mili giây, ISO UTC và thời gian theo múi giờ đã chọn. `Intl.DateTimeFormat` dùng dữ liệu múi giờ của trình duyệt, gồm DST; có Việt Nam/UTC/Tokyo/New York/London.

### Phân tích URL

- Chỉ nhận HTTP/HTTPS đầy đủ, tối đa 64 KB và 500 query parameters. Dùng URL parser chuẩn của trình duyệt, không truy cập URL.
- Xem hostname, cổng, đường dẫn, hash và thông tin đăng nhập nếu có; thêm/sửa/xóa query với thứ tự và key trùng được giữ. Chỉ xuất/sao chép sau khi áp dụng các chỉnh sửa đang chờ.
- Áp dụng query dùng `URLSearchParams`, nên mã hóa có thể được chuẩn hóa (ví dụ khoảng trắng thành `+`). Bỏ tracking khi chưa sửa query giữ nguyên mã hóa các cặp query còn lại; không xóa tùy tiện `ref` hoặc query không nằm trong danh sách công bố.
- Danh sách tracking: `utm_*`, `fbclid`, `gclid`, `dclid`, `msclkid`, `igshid`, `mc_cid`, `mc_eid`, `_ga`, không phân biệt hoa/thường. Hash được giữ; kết quả URL vẫn có thể chứa mật khẩu nếu đầu vào có.

### Nén & đổi ảnh hàng loạt

- Nhận PNG/JPEG/WebP/BMP; thêm nhiều lần, tối đa 30 ảnh, 20 MB/ảnh, 100 MB đầu vào. Kiểm tra ảnh decode thật: tối đa 16 triệu pixel và 8.192 px mỗi cạnh; báo lỗi từng file và giữ file hợp lệ.
- Xử lý tuần tự, nhường event loop giữa ảnh, thumbnail tối đa 80 px. Có tiến trình/hủy, không áp kết quả từ tác vụ cũ sau khi đổi thiết lập hoặc xóa danh sách. Canvas giải phóng sau mỗi ảnh; giới hạn 100 MB tổng kết quả.
- Đổi cạnh dài tối đa, giữ tỉ lệ và không phóng lớn; JPEG ghép nền màu đã chọn, PNG/WebP giữ alpha. Chất lượng chỉ áp dụng JPEG/WebP. Dữ liệu EXIF/GPS gốc không được chép sang ảnh canvas; màu có thể phụ thuộc trình duyệt. Không bảo đảm file nhỏ hơn bản gốc.
- Tải từng ảnh hoặc một ZIP32 STORE (ảnh đã được nén, không nén ZIP thêm), có CRC32 và tên UTF-8. Tên file có tiền tố ID tránh trùng; đuôi theo MIME thực tế nếu trình duyệt fallback PNG. Tạo ZIP có thể hủy, cũng nhường event loop theo chunk 1 MB.

## Chỉnh sửa ảnh

- Chọn, kéo thả hoặc dán ảnh PNG/JPEG/WebP/BMP; tối đa 20 MB, 16 triệu pixel và 8.192 px mỗi cạnh. Giữ nguyên ảnh đang chỉnh nếu tệp mới không hợp lệ.
- Kéo chọn vùng bằng chuột/cảm ứng hoặc nhập tọa độ pixel. Chọn font, cỡ, độ đậm, màu và căn chữ; lấy màu trực tiếp từ ảnh.
- Thay chữ bằng cách phủ nền đơn sắc; có thể tắt phủ nền để thêm chữ. Không phục hồi nền có họa tiết và không tự khớp font.
- Giữ một dòng tự giảm cỡ chữ theo vùng; chế độ nhiều dòng tôn trọng xuống dòng và chia dòng dài. Báo khi chữ không vừa vùng. Xem trước riêng, bấm Áp dụng để lưu; nút tải tạm khóa khi phần chữ đang xem trước chưa áp dụng.
- OCR vùng chọn dùng engine và dữ liệu Việt–Anh sẵn có, có thể hủy; cần HTTP/HTTPS hoặc localhost. Nhập chữ thủ công và chỉnh ảnh dùng được qua `file://`.
- Cắt theo vùng, phủ màu, che bằng ô pixel, xoay phải 90°, lật ngang và đổi kích thước có khóa tỉ lệ. Dùng phủ màu để che kín nội dung cần ẩn.
- Hoàn tác/làm lại tối đa 8 bước, tự giảm số bước theo giới hạn bộ nhớ 24 triệu pixel cho mỗi ngăn lịch sử. Về ảnh gốc cũng hoàn tác được. Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z hoạt động ngoài ô nhập liệu.
- Xuất PNG/JPEG/WebP; JPEG ghép nền trắng, PNG/WebP giữ alpha. Nếu trình duyệt trả về PNG thay định dạng yêu cầu, tải với đúng đuôi và thông báo.
- Mọi xử lý diễn ra trên thiết bị, không gửi ảnh hoặc chữ tới máy chủ. Đây là tiện ích riêng của IT Basic, không phải nội dung kiến thức dùng chung với AV Lore.

## Công cụ QR

- Đọc một QR từ ảnh chọn, kéo thả hoặc dán từ clipboard; sao chép kết quả.
- Chỉ hiện nút mở đường dẫn cho giao thức HTTP/HTTPS; không tự truy cập nội dung QR.
- Với QR là URL, nút **Xem link đích** tra chuyển hướng HTTP qua API cùng website,
  hiện URL cuối, các bước chuyển hướng, sao chép/mở link đích và hủy tra cứu.
  Không gửi request khi mới quét QR. Khi bấm tra, URL được gửi tới máy chủ và
  có thể được tính là lượt truy cập bởi dịch vụ đích; ảnh QR vẫn ở trên thiết bị.
- Trên Vercel, API được triển khai từ `api/expand-url.js` khi push code. Nếu
  dùng VPS, cài service riêng theo [hướng dẫn](../deploy/qr-resolver/README.md).
  Máy chủ chỉ phục vụ file tĩnh hoặc `file://` vẫn đọc/tạo QR, nhưng chưa tra short URL được.
  Chỉ theo redirect HTTP; JavaScript, meta refresh, đăng nhập hoặc mở ứng dụng
  có thể không tra được. Kết quả không phải xác nhận link an toàn.
- Tạo QR từ đường dẫn hoặc văn bản, hỗ trợ tiếng Việt/emoji, chọn kích thước và mức sửa lỗi, tải PNG.
- Ảnh đầu vào: PNG/JPEG/WebP/GIF/BMP, tối đa 20 MB và 40 triệu pixel. Ảnh GIF dùng khung hình đầu tiên.
- Đọc/tạo QR tại trình duyệt, không tải ảnh lên máy chủ, không lưu lịch sử hoặc dùng dịch vụ QR bên ngoài.

## Ảnh → Văn bản

- Chọn, kéo thả hoặc dán ảnh PNG/JPEG/WebP/BMP; tối đa 20 MB và 40 triệu pixel.
- Chọn tiếng Việt, tiếng Anh hoặc cả hai. Mặc định ưu tiên tiếng Việt.
- Xem tiến trình, hủy tác vụ, chỉnh lại kết quả, sao chép và tải TXT.
- Engine OCR và dữ liệu Việt/Anh phục vụ từ `assets/vendor/`; không dùng CDN hay API OCR bên ngoài.
- Có cả bản SIMD và không SIMD cho engine LSTM. Các file `.wasm.js` đã chứa binary WASM.
- Độ chính xác phụ thuộc độ rõ, font, góc chụp và ngôn ngữ của ảnh; có thể sửa văn bản sau nhận dạng.

## Ảnh → PDF

- Chọn hoặc kéo thả nhiều ảnh, thêm ảnh nhiều lần; xem ảnh thu nhỏ, đổi thứ tự bằng nút ↑ ↓ và xóa từng ảnh.
- Gom thành một PDF, mỗi ảnh một trang. Chọn A4, Letter hoặc trang theo tỉ lệ ảnh; hướng tự động/dọc/ngang; lề 0/10/20 mm.
- PNG/JPEG/WebP/BMP; tối đa 50 ảnh, 20 MB/ảnh, tổng 100 MB và 40 triệu pixel/ảnh. Báo lỗi từng tệp và giữ các ảnh hợp lệ.
- Giữ tỉ lệ, căn giữa, không cắt; nền trắng cho ảnh trong suốt. Chuyển ảnh sang JPEG với cạnh dài tối đa 3.200 px, chọn chất lượng và tên PDF.
- Xem tiến trình, hủy tạo mà vẫn giữ danh sách ảnh. Chạy hoàn toàn trong trình duyệt, không tải ảnh lên máy chủ hoặc gọi CDN; dùng được qua `file://`.
- Đây là tiện ích riêng của IT Basic, không phải nội dung kiến thức dùng chung với AV Lore. PDF chứa ảnh, không có lớp OCR để tìm kiếm văn bản.

## Format & Preview

- JSON: format, minify, cây dữ liệu có thể đóng/mở; giữ chính xác số lớn và số thập phân.
- Markdown: format và preview tiêu đề, bảng, danh sách, code block.
- YAML: format và cây dữ liệu; dùng YAML Core Schema, ngày tháng dạng thường được giữ thành chuỗi.
- HTML: format và preview giữ CSS trong thẻ `<style>`, style inline, ID và cấu trúc head/body; CSS: format và xem mã. Preview loại script, form và tài nguyên từ xa; giữ hình dáng nút/ô nhập nhưng vô hiệu hóa thao tác.
- Chọn thụt lề, mở hoặc kéo thả một tệp UTF-8 (JSON/Markdown/YAML/HTML/CSS/TXT, tối đa 1 MB); tự chọn định dạng theo đuôi file hoặc nhận diện nội dung TXT. Có dữ liệu mẫu, sao chép và tải kết quả. Tệp lỗi không ghi đè đầu vào đang có.
- Preview mở rộng có chiều rộng vừa cửa sổ, desktop 1440 px, tablet 768 px và mobile 375 px; CSS responsive chạy theo chiều rộng khung. Markdown giữ kiểu trình bày riêng.
- Báo lỗi cú pháp ngắn gọn, kèm vị trí khi parser cung cấp; không in stack trace hoặc toàn bộ đầu vào. Nếu dán HTML nhưng chọn CSS/định dạng khác, gợi ý và cho đổi sang HTML bằng một nút.
- Preview Markdown/HTML dùng DOMPurify và iframe sandbox với CSP hạn chế, không chạy JavaScript hoặc tải ảnh ngoài.
- Tối đa 1 MB đầu vào; cây preview giới hạn số node, tab Mã vẫn có dữ liệu đầy đủ.

## Chuyển đổi dữ liệu

- Văn bản UTF-8 ↔ Base64, Base64 URL-safe, hex.
- URL component, URL đầy đủ, form URL encode/decode; chế độ form giải mã dấu `+` thành khoảng trắng.
- HTML entities encode/decode; văn bản ↔ JSON string.
- JSON ↔ YAML; JSON ↔ CSV. JSON → CSV nhận mảng object, hợp nhất tên cột; giá trị object/array lồng được ghi thành chuỗi JSON.
- CSV → JSON giữ giá trị dạng chuỗi theo mặc định; có tùy chọn nhận dạng số, boolean, null. Chuỗi có số 0 đầu vẫn được giữ nguyên.
- Đảo chiều, dùng kết quả làm đầu vào, mở tệp, dữ liệu mẫu, sao chép và tải xuống.
- Không âm thầm làm tròn số lớn. Dữ liệu lỗi sẽ xóa kết quả cũ và hiện lỗi.
- Tối đa 2 MB đầu vào, tệp văn bản phải là UTF-8.

## Cấu trúc

- `assets/styles.css`: giao diện chung cho các trang tiện ích.
- `assets/utilities-core.js`: parser JSON chính xác, canonical JSON, diff, bảng/CSV, văn bản, timestamp và URL; logic thuần dùng chung với kiểm thử.
- `assets/utilities-ui.js`, `assets/utilities.css`: nhập file, thông báo và giao diện sáu tiện ích.
- `assets/diff-worker.js`: so sánh trong Worker. `assets/zip-store.js`: ghi ZIP cho ảnh đã xử lý.
- `assets/diff.js`, `json-table.js`, `text-clean.js`, `timestamp.js`, `url.js`, `image-batch.js`: tương tác từng công cụ.
- `assets/qr.js`, `assets/qr-worker.js`: giao diện và xử lý QR.
- `assets/qr-expand.js`: tra link đích khi người dùng bấm; API tùy chọn nằm trong `deploy/qr-resolver/`.
- `assets/common.js`: thao tác tệp, clipboard, tải kết quả, phím tắt.
- `assets/data.js`: logic parse/serialize và chuyển đổi dùng chung.
- `assets/ocr.js`, `assets/format.js`, `assets/convert.js`: xử lý OCR, format và chuyển đổi; `assets/format-preview.css` bổ sung giao diện nhập file và preview mở rộng.
- `assets/image-editor.js`, `assets/image-editor.css`: xử lý và giao diện chỉnh ảnh, OCR vùng chọn.
- `assets/image-pdf.js`, `assets/image-pdf.css`: xử lý và giao diện gom ảnh thành PDF.
- `assets/vendor/`: thư viện ghim phiên bản và giấy phép, phục vụ cùng trang để không phụ thuộc CDN.
- `qr/index.html`: trang QR riêng.
- Thư mục `tools/` có sẵn ở gốc repo chứa các script build/kiểm tra phần kiến thức và được giữ riêng.

## Thư viện

- [jsQR 1.4.0](https://github.com/cozmo/jsQR), Apache-2.0: đọc QR.
- [qrcode-generator 1.4.4](https://github.com/kazuhikoarase/qrcode-generator), MIT: tạo QR.
- [Tesseract.js 6.0.1](https://github.com/naptha/tesseract.js), [Tesseract.js Core 6.0.0](https://github.com/naptha/tesseract.js-core), Apache-2.0: OCR; dữ liệu `@tesseract.js-data/eng` và `vie` 1.0.0 (`4.0.0_best_int`).
- [Prettier 3.6.2](https://github.com/prettier/prettier), MIT: format Markdown/YAML/HTML/CSS.
- [Marked 15.0.12](https://github.com/markedjs/marked), MIT: render Markdown.
- [DOMPurify 3.4.17](https://github.com/cure53/DOMPurify), Apache-2.0/MPL-2.0: làm sạch preview HTML.
- [js-yaml 4.1.1](https://github.com/nodeca/js-yaml), MIT: YAML.
- [Papa Parse 5.5.3](https://github.com/mholt/PapaParse), MIT: CSV.
- [lossless-json 4.3.0](https://github.com/josdejong/lossless-json), MIT: giữ chính xác giá trị số JSON.
- [PDF-LIB 1.17.1](https://github.com/Hopding/pdf-lib), MIT: tạo PDF từ ảnh; thư viện và giấy phép được phục vụ từ `assets/vendor/`.

Giấy phép nằm cạnh mỗi thư viện trong `assets/vendor/`.

## Kiểm thử

Logic chuyển đổi, không cần cài dependency:

```sh
node --test personal-tools/tests/data.test.cjs personal-tools/tests/utilities.test.cjs
node --test personal-tools/tests/qr-resolver.test.cjs
```

Kiểm thử trình duyệt cần Playwright và Chrome/Chromium. Có thể cài Playwright ở thư mục tạm để không tạo package/node_modules trong repo:

```sh
npm install --prefix /tmp/personal-tools-qa --no-audit --no-fund playwright@1.56.1
NODE_PATH=/tmp/personal-tools-qa/node_modules node personal-tools/tests/browser.cjs
```

Trên macOS test dùng Chrome có sẵn. Hệ điều hành khác dùng Chromium của Playwright hoặc biến `PERSONAL_TOOLS_CHROME` để chỉ định executable. Test tự chạy/dừng HTTP server localhost, kiểm tra sáu tiện ích mới (Worker/hủy/phân trang, số lớn/CSV, Unicode, epoch âm/DST, query trùng, PNG/JPEG/WebP/alpha và ZIP được giải nén/kiểm CRC bằng Python 3), kiểm tra chỉnh ảnh (thay chữ Việt một dòng, vùng ảnh ngoài phần sửa, lấy màu, hoàn tác/làm lại, cắt/xoay/lật/resize, OCR/hủy, PNG/JPEG/WebP và alpha), QR thật và tra link qua API giả lập, OCR thật Việt/Anh, PDF, 20 phép chuyển đổi, 5 định dạng, preview cách ly, clipboard/download và bố cục 360/768/1440 px. Ảnh chụp và tệp tải được lưu ở thư mục tạm có đường dẫn in trong output.

Website hiện tại trên Vercel tự nhận API từ `api/expand-url.js` và cấu hình `vercel.json`. Workflow VPS hiện tại vẫn giữ nguyên, tự đồng bộ `personal-tools/` và loại trừ `tools/`, `deploy/`; nếu dùng VPS thì cài service và thêm location Nginx theo hướng dẫn.
