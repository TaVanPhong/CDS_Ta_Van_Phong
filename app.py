from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import re
import os
from pathlib import Path
import gzip
import unicodedata

app = Flask(__name__)
CORS(app)


       
       


def _normalize(text: str) -> str:
    """Chuẩn hoá Unicode NFC và về chữ thường."""
    return unicodedata.normalize('NFC', text).lower()


def _read_word_file(path: Path) -> set:
    """Đọc tệp từ điển (mỗi dòng 1 từ). Hỗ trợ .txt và .gz."""
    words: set = set()
    if not path.exists():
        return words
    try:
        def _consume_lines(iterable):
            for raw in iterable:
                # Loại bỏ BOM và khoảng trắng đầu/cuối, chuẩn hoá và về chữ thường
                try:
                    raw_str = str(raw)
                except Exception:
                    continue
                line = _normalize(raw_str.replace('\ufeff', '').strip())
                if not line:
                    continue
                # Nếu là 1 từ duy nhất (không có khoảng trắng), thêm trực tiếp nếu hợp lệ
                if ' ' not in line and '\t' not in line:
                    if re.fullmatch(r'[A-Za-zÀ-ỹ]+', line):
                        words.add(line)
                    else:
                        # Fallback: cố gắng trích token chữ cái
                        for token in re.findall(r'[A-Za-zÀ-ỹ]+', line):
                            words.add(_normalize(token))
                    continue
                # Nếu là cụm/chuỗi, tách theo ký tự không phải chữ
                for token in re.findall(r'[A-Za-zÀ-ỹ]+', line):
                    words.add(_normalize(token))

        if path.suffix == '.gz':
            with gzip.open(path, 'rt', encoding='utf-8', errors='ignore') as f:
                _consume_lines(f)
        else:
            _consume_lines(path.read_text(encoding='utf-8', errors='ignore').splitlines())
    except Exception as exc:
        print(f"⚠️ Không thể đọc từ điển tại {path}: {exc}")
    return words


def load_dictionary() -> set:
    """Tải từ điển: ưu tiên data/vietnamese_words.txt(.gz), gộp thêm custom_dictionary.txt.
    Đường dẫn tuyệt đối dựa theo app.root_path để tránh lệch thư mục làm việc.
    """
    base: set = set()
    data_dir = Path(app.root_path) / 'data'
    dict_path_txt = data_dir / 'vietnamese_words.txt'
    dict_path_gz = data_dir / 'vietnamese_words.txt.gz'

    # Ưu tiên file ngoài, nếu không có thì dùng bộ nhỏ tích hợp
    if dict_path_txt.exists() or dict_path_gz.exists():
        base |= _read_word_file(dict_path_txt if dict_path_txt.exists() else dict_path_gz)
    else:
        base |= _base_dictionary()

    # Ghép thêm custom
    base |= _read_word_file(data_dir / 'custom_dictionary.txt')

    print(f"📘 Từ điển nạp {len(base)} từ từ {dict_path_txt if dict_path_txt.exists() else dict_path_gz}")
    return base


vietnamese_dictionary = load_dictionary()


def _append_to_custom_dictionary(new_words: list[str]) -> int:
    """Ghi thêm vào data/custom_dictionary.txt (UTF-8), trả về số từ mới thực sự được thêm.
    Tự động chuẩn hoá chữ thường và Unicode NFC, loại trùng.
    """
    data_dir = Path(app.root_path) / 'data'
    data_dir.mkdir(parents=True, exist_ok=True)
    custom_path = data_dir / 'custom_dictionary.txt'

    # Đọc sẵn hiện có để tránh trùng
    existing: set[str] = _read_word_file(custom_path)
    added = 0
    with custom_path.open('a', encoding='utf-8') as f:
        for w in new_words:
            nw = _normalize(str(w))
            if not nw or not re.fullmatch(r'[A-Za-zÀ-ỹ]+', nw):
                continue
            if nw in existing:
                continue
            f.write(nw + "\n")
            existing.add(nw)
            added += 1
    return added

def levenshtein_distance(str1, str2):
    """Tính khoảng cách Levenshtein giữa hai chuỗi"""
    if len(str1) < len(str2):
        return levenshtein_distance(str2, str1)
    
    if len(str2) == 0:
        return len(str1)
    
    previous_row = list(range(len(str2) + 1))
    for i, c1 in enumerate(str1):
        current_row = [i + 1]
        for j, c2 in enumerate(str2):
            insertions = previous_row[j + 1] + 1
            deletions = current_row[j] + 1
            substitutions = previous_row[j] + (c1 != c2)
            current_row.append(min(insertions, deletions, substitutions))
        previous_row = current_row
    
    return previous_row[-1]

def calculate_similarity(word1, word2):
    """Tính độ tương đồng giữa hai từ"""
    if len(word1) == 0 and len(word2) == 0:
        return 1.0
    
    longer = word1 if len(word1) > len(word2) else word2
    shorter = word2 if len(word1) > len(word2) else word1
    
    edit_distance = levenshtein_distance(longer, shorter)
    return (len(longer) - edit_distance) / len(longer)

def find_suggestions(word):
    """Tìm từ gợi ý dựa trên độ tương đồng (cải thiện để tìm được nhiều gợi ý hơn)."""
    candidates = []
    
    # Mở rộng phạm vi tìm kiếm độ dài
    min_len = max(1, len(word) - 2)
    max_len = len(word) + 2
    
    # Tìm kiếm chính
    for dict_word in vietnamese_dictionary:
        if min_len <= len(dict_word) <= max_len:
            sim = calculate_similarity(word, dict_word)
            if sim >= 0.6:
                candidates.append((sim, dict_word))
    
    # Nếu không tìm được gợi ý với ngưỡng 0.6, thử với ngưỡng thấp hơn
    if len(candidates) < 3:
        for dict_word in vietnamese_dictionary:
            if min_len <= len(dict_word) <= max_len:
                sim = calculate_similarity(word, dict_word)
                if sim >= 0.5:
                    candidates.append((sim, dict_word))
    
    # Xử lý các trường hợp đặc biệt
    special_suggestions = get_special_suggestions(word)
    if special_suggestions:
        candidates.extend([(0.8, suggestion) for suggestion in special_suggestions])
    
    # Sắp xếp theo độ tương đồng và trả về top-5
    candidates.sort(key=lambda x: x[0], reverse=True)
    return [w for _, w in candidates[:5]]

def get_special_suggestions(word):
    """Xử lý các trường hợp đặc biệt để tìm gợi ý thông minh hơn."""
    suggestions = []
    
    print(f"🔍 Đang xử lý từ đặc biệt: {word}")
    
    # Xử lý từ có ký tự lặp lại (như capppuchino -> cappuccino)
    if len(word) > 3:
        # Loại bỏ ký tự lặp liên tiếp
        cleaned = re.sub(r'(.)\1+', r'\1', word)
        print(f"  - Loại bỏ ký tự lặp: {word} -> {cleaned}")
        if cleaned != word and cleaned in vietnamese_dictionary:
            suggestions.append(cleaned)
            print(f"  ✓ Thêm gợi ý: {cleaned}")
        
        # Thử loại bỏ ký tự cuối lặp
        if word[-1] == word[-2]:
            cleaned = word[:-1]
            if cleaned in vietnamese_dictionary:
                suggestions.append(cleaned)
                print(f"  ✓ Thêm gợi ý: {cleaned}")
        
        # Xử lý trường hợp có 3 ký tự giống nhau liên tiếp
        for i in range(len(word) - 2):
            if word[i] == word[i+1] == word[i+2]:
                # Thử bỏ 1 ký tự lặp
                test_word = word[:i+1] + word[i+2:]
                if test_word in vietnamese_dictionary:
                    suggestions.append(test_word)
                    print(f"  ✓ Thêm gợi ý: {test_word}")
                # Thử bỏ 2 ký tự lặp
                test_word = word[:i+1] + word[i+3:]
                if test_word in vietnamese_dictionary:
                    suggestions.append(test_word)
                    print(f"  ✓ Thêm gợi ý: {test_word}")
                break
    
    # Xử lý từ có thể thiếu dấu
    if 'a' in word or 'o' in word or 'e' in word or 'u' in word:
        # Thử thêm dấu tiếng Việt
        for char in ['a', 'o', 'e', 'u']:
            if char in word:
                for accent in ['à', 'á', 'ả', 'ã', 'ạ', 'ă', 'ằ', 'ắ', 'ẳ', 'ẵ', 'ặ']:
                    test_word = word.replace(char, accent)
                    if test_word in vietnamese_dictionary:
                        suggestions.append(test_word)
                        print(f"  ✓ Thêm gợi ý: {test_word}")
                break
    
    # Xử lý từ có thể thừa ký tự
    if len(word) > 2:
        # Thử bỏ ký tự cuối
        test_word = word[:-1]
        if test_word in vietnamese_dictionary:
            suggestions.append(test_word)
            print(f"  ✓ Thêm gợi ý: {test_word}")
        
        # Thử bỏ ký tự đầu
        test_word = word[1:]
        if test_word in vietnamese_dictionary:
            suggestions.append(test_word)
            print(f"  ✓ Thêm gợi ý: {test_word}")
    
    # Xử lý trường hợp đặc biệt cho từ nước ngoài
    if 'capp' in word.lower():
        print(f"  - Phát hiện từ cà phê: {word}")
        # Gợi ý các biến thể của cappuccino
        coffee_variants = ['cappuccino', 'capuccino', 'capuchino']
        for variant in coffee_variants:
            if variant in vietnamese_dictionary:
                suggestions.append(variant)
                print(f"  ✓ Thêm gợi ý cà phê: {variant}")
    
    print(f"  📝 Tổng gợi ý đặc biệt: {suggestions}")
    return suggestions

def check_spelling(text):
    """Kiểm tra chính tả dựa trên từ điển đã nạp."""
    # Nếu từ điển còn quá nhỏ, bỏ qua kiểm tra để tránh báo sai hàng loạt
    if len(vietnamese_dictionary) < 300:
        return []

    normalized = _normalize(text)
    # Chỉ bắt token là chuỗi chữ cái tiếng Việt
    tokens = re.findall(r'[A-Za-zÀ-ỹ]+', normalized)

    misspelled_words = []
    for token in tokens:
        # Bỏ qua token quá ngắn và những token có thể là chữ cái đơn
        if len(token) <= 2:
            continue
        if token in vietnamese_dictionary:
            continue
            
        # Kiểm tra thêm: từ có vẻ không hợp lệ (quá dài, có ký tự lặp bất thường)
        is_suspicious = (
            len(token) > 15 or  # Từ quá dài
            re.search(r'(.)\1{3,}', token) or  # Có 4 ký tự giống nhau liên tiếp
            re.search(r'[aeiou]{5,}', token) or  # Có 5 nguyên âm liên tiếp
            re.search(r'[bcdfghjklmnpqrstvwxyz]{8,}', token)  # Có 8 phụ âm liên tiếp
        )
        
        suggestions = find_suggestions(token)
        misspelled_words.append({
            'word': token,
            'suggestions': suggestions,
            'suspicious': is_suspicious
        })
        
        # Debug log
        print(f"🔍 Phát hiện từ sai: '{token}' (độ dài: {len(token)}, đáng ngờ: {is_suspicious})")

    print(f"📊 Tổng số từ sai phát hiện được: {len(misspelled_words)}")
    return misspelled_words




@app.get('/api/reload-dictionary')
def reload_dictionary():
    """Reload từ điển từ file mà không cần khởi động lại server."""
    global vietnamese_dictionary
    vietnamese_dictionary = load_dictionary()
    return jsonify({
        'success': True,
        'message': f'Đã nạp lại từ điển: {len(vietnamese_dictionary)} từ',
        'rootPath': str(Path(app.root_path)),
    })


@app.post('/api/add-custom-words')
def add_custom_words():
    """Thêm 1 hoặc nhiều từ vào custom_dictionary và nạp lại ngay.
    Body JSON có thể là {"word": "từ"} hoặc {"words": ["từ1", "từ2"]} hoặc {"text": "mỗi dòng 1 từ"}.
    """
    try:
        data = request.get_json(silent=True) or {}
        words: list[str] = []
        if isinstance(data.get('word'), str):
            words.append(data['word'])
        if isinstance(data.get('words'), list):
            words.extend([str(x) for x in data['words']])
        if isinstance(data.get('text'), str):
            words.extend([line for line in data['text'].splitlines()])

        if not words:
            return jsonify({'error': 'Không có từ nào để thêm'}), 400

        added = _append_to_custom_dictionary(words)
        # Reload để áp dụng ngay
        global vietnamese_dictionary
        vietnamese_dictionary = load_dictionary()

        return jsonify({
            'success': True,
            'added': added,
            'totalWords': len(vietnamese_dictionary),
        })
    except Exception as exc:
        return jsonify({'error': f'Lỗi khi thêm từ: {exc}'}), 500


@app.get('/api/contains')
def contains_word():
    """Kiểm tra 1 từ đã có trong từ điển chưa, trả về gợi ý nếu chưa có."""
    q = request.args.get('word', '').strip()
    if not q:
        return jsonify({'error': 'Thiếu tham số word'}), 400
    w = _normalize(q)
    exists = w in vietnamese_dictionary
    suggestions = [] if exists else find_suggestions(w)
    return jsonify({
        'word': w,
        'exists': exists,
        'suggestions': suggestions,
    })


@app.post('/api/upload-dictionary')
def upload_dictionary():
    """Nhận file từ điển (.txt hoặc .gz), lưu vào data/ và nạp lại ngay.
    Lưu ý: dùng app.root_path để đảm bảo đúng thư mục khi chạy từ nơi khác.
    """
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'Thiếu file từ điển (form field name: file)'}), 400
        f = request.files['file']
        if f.filename == '':
            return jsonify({'error': 'Tên file không hợp lệ'}), 400

        # Luôn lưu vào thư mục data cạnh app.py
        data_dir = Path(app.root_path) / 'data'
        data_dir.mkdir(parents=True, exist_ok=True)

        lower_name = f.filename.lower()
        if lower_name.endswith('.gz'):
            save_path = data_dir / 'vietnamese_words.txt.gz'
        else:
            save_path = data_dir / 'vietnamese_words.txt'

        f.save(str(save_path))

        # Nạp lại từ điển
        global vietnamese_dictionary
        vietnamese_dictionary = load_dictionary()

        return jsonify({
            'success': True,
            'message': f'Đã tải và nạp {len(vietnamese_dictionary)} từ từ {f.filename}',
            'savedPath': str(save_path),
        })
    except Exception as exc:
        return jsonify({'error': f'Lỗi khi tải từ điển: {exc}'}), 500

@app.get('/api/dictionary-info')
def dictionary_info():
    """Thông tin nhanh về từ điển đang dùng (đường dẫn, số từ)."""
    data_dir = Path(app.root_path) / 'data'
    dict_path_txt = data_dir / 'vietnamese_words.txt'
    dict_path_gz = data_dir / 'vietnamese_words.txt.gz'
    active_path = None
    if dict_path_txt.exists():
        active_path = str(dict_path_txt)
    elif dict_path_gz.exists():
        active_path = str(dict_path_gz)

    return jsonify({
        'rootPath': str(Path(app.root_path)),
        'dataDir': str(data_dir),
        'activeDictionaryPath': active_path,
        'wordCount': len(vietnamese_dictionary),
    })

@app.route('/')
def index():
    """Trang chủ"""
    return send_from_directory('public', 'index.html')

@app.route('/<path:filename>')
def static_files(filename):
    """Phục vụ các file tĩnh"""
    return send_from_directory('public', filename)

@app.route('/api/check-text', methods=['POST'])
def check_text():
    """API kiểm tra văn bản"""
    try:
        # Đọc JSON an toàn, fallback sang form hoặc raw body nếu cần
        data = request.get_json(silent=True) or {}
        if not isinstance(data, dict):
            data = {}
        text = str(data.get('text', '')).strip()
        if not text and request.form.get('text'):
            text = str(request.form.get('text', '')).strip()
        if not text and request.data:
            try:
                text = str(request.data.decode('utf-8')).strip()
            except Exception:
                pass
        
        if not text:
            return jsonify({
                'error': 'Vui lòng nhập văn bản để kiểm tra'
            }), 400
        
        # Kiểm tra chính tả
        spelling_errors = check_spelling(text)
        
        # Tính thống kê
        total_words = len(text.split())
        total_sentences = len(re.split(r'[.!?]+', text))
        
        return jsonify({
            'success': True,
            'data': {
                'originalText': text,
                'spellingErrors': spelling_errors,
                'summary': {
                    'totalWords': total_words,
                    'totalSentences': total_sentences,
                    'spellingErrorCount': len(spelling_errors)
                }
            }
        })
        
    except Exception as error:
        print(f'Error checking text: {error}')
        return jsonify({
            'error': f'Có lỗi xảy ra khi kiểm tra văn bản: {error}'
        }), 500

if __name__ == '__main__':
    print("🚀 Khởi động Text Checker Pro...")
    print("📝 Hệ thống kiểm tra văn bản tiếng Việt")
    print("🌐 Server sẽ chạy tại: http://localhost:5000")
    print("📖 Để dừng server, nhấn Ctrl+C")
    print("-" * 50)
    
    app.run(debug=True, host='0.0.0.0', port=5000) 