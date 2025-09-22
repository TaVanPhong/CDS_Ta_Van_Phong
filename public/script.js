// DOM Elements
const textInput = document.getElementById('textInput');
const checkBtn = document.getElementById('checkBtn');
const clearBtn = document.getElementById('clearBtn');
const sampleBtn = document.getElementById('sampleBtn');
const resultsSection = document.getElementById('resultsSection');
const loadingSection = document.getElementById('loadingSection');
const spellingSection = document.getElementById('spellingSection');
const correctedSection = document.getElementById('correctedSection');
const spellingList = document.getElementById('spellingList');
const correctedText = document.getElementById('correctedText');
const toastContainer = document.getElementById('toastContainer');

    // Debug: Kiểm tra các element DOM
    console.log('🔍 Kiểm tra các element DOM:');
    console.log('textInput:', textInput);
    console.log('correctedText:', correctedText);
    console.log('spellingList:', spellingList);
    console.log('resultsSection:', resultsSection);
    
    // Kiểm tra xem có element nào bị null không
    if (!correctedText) {
        console.error('❌ correctedText element bị null!');
        console.log('🔍 Tìm kiếm element với ID khác:');
        const correctedTextById = document.getElementById('correctedText');
        console.log('getElementById correctedText:', correctedTextById);
    }

// File Upload Elements
const fileUploadArea = document.getElementById('fileUploadArea');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const fileName = document.getElementById('fileName');
const fileSize = document.getElementById('fileSize');
const removeFileBtn = document.getElementById('removeFileBtn');
// Dictionary Management UI removed

// Global Variables
let currentFile = null;
let extractedText = '';

// Event Listeners
document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 DOM đã load xong');
    setupEventListeners();
    setupFileUpload();
    
    // Debug: Kiểm tra lại các element sau khi DOM load
    setTimeout(() => {
        console.log('🔍 Kiểm tra lại các element sau khi DOM load:');
        console.log('correctedText:', document.getElementById('correctedText'));
        console.log('spellingList:', document.getElementById('spellingList'));
        console.log('resultsSection:', document.getElementById('resultsSection'));
    }, 100);
});

function setupEventListeners() {
    checkBtn.addEventListener('click', checkText);
    clearBtn.addEventListener('click', clearAll);
    sampleBtn.addEventListener('click', loadSampleText);
    
    // Debug: Kiểm tra các element sau khi setup
    console.log('🔍 Sau khi setup event listeners:');
    console.log('checkBtn:', checkBtn);
    console.log('correctedText:', correctedText);
    
    // Keyboard shortcuts
    document.addEventListener('keydown', function(e) {
        if (e.ctrlKey && e.key === 'Enter') {
            e.preventDefault();
            checkText();
        }
        if (e.ctrlKey && e.key === 'l') {
            e.preventDefault();
            clearAll();
        }
        if (e.ctrlKey && e.key === 's') {
            e.preventDefault();
            loadSampleText();
        }
    });
}

function setupFileUpload() {
    // Click to upload
    fileUploadArea.addEventListener('click', () => fileInput.click());
    
    // File input change
    fileInput.addEventListener('change', handleFileSelect);
    
    // Drag and drop events
    fileUploadArea.addEventListener('dragover', handleDragOver);
    fileUploadArea.addEventListener('dragleave', handleDragLeave);
    fileUploadArea.addEventListener('drop', handleDrop);
    
    // Remove file button
    removeFileBtn.addEventListener('click', removeFile);
}

// Dictionary API functions removed (UI hidden)

// File Upload Functions
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        processFile(file);
    }
}

function handleDragOver(event) {
    event.preventDefault();
    fileUploadArea.classList.add('dragover');
}

function handleDragLeave(event) {
    event.preventDefault();
    fileUploadArea.classList.remove('dragover');
}

function handleDrop(event) {
    event.preventDefault();
    fileUploadArea.classList.remove('dragover');
    
    const files = event.dataTransfer.files;
    if (files.length > 0) {
        const file = files[0];
        if (isValidFileType(file)) {
            processFile(file);
        } else {
            showToast('Chỉ hỗ trợ file Word (.docx, .doc)', 'error');
        }
    }
}

function isValidFileType(file) {
    const validTypes = [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/msword',
        'application/vnd.ms-word'
    ];
    return validTypes.includes(file.type) || 
           file.name.endsWith('.docx') || 
           file.name.endsWith('.doc');
}

function processFile(file) {
    currentFile = file;
    displayFileInfo(file);
    
    // Extract text from Word file
    extractTextFromWord(file);
}

function displayFileInfo(file) {
    fileName.textContent = file.name;
    fileSize.textContent = formatFileSize(file.size);
    fileInfo.style.display = 'block';
    
    // Auto-fill text input with extracted text
    textInput.value = 'Đang xử lý file Word...';
    textInput.disabled = true;
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function extractTextFromWord(file) {
    const reader = new FileReader();
    
    reader.onload = function(event) {
        const arrayBuffer = event.target.result;
        
        // Use mammoth.js to extract text from Word document
        mammoth.extractRawText({arrayBuffer: arrayBuffer})
            .then(function(result) {
                extractedText = result.value;
                textInput.value = extractedText;
                textInput.disabled = false;
                
                showToast('Đã trích xuất văn bản từ file Word thành công!', 'success');
            })
            .catch(function(error) {
                console.error('Error extracting text:', error);
                textInput.value = 'Không thể trích xuất văn bản từ file này. Vui lòng thử file khác.';
                textInput.disabled = false;
                showToast('Không thể trích xuất văn bản từ file này', 'error');
            });
    };
    
    reader.readAsArrayBuffer(file);
}

function removeFile() {
    currentFile = null;
    extractedText = '';
    fileInfo.style.display = 'none';
    textInput.value = '';
    textInput.disabled = false;
    fileInput.value = '';
}

// Text Checking Functions
async function checkText() {
    const text = textInput.value.trim();
    
    if (!text) {
        showToast('Vui lòng nhập văn bản hoặc tải lên file Word', 'error');
        return;
    }
    
    showLoading();
    
    try {
        const response = await fetch('http://localhost:5000/api/check-text', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ text: text })
        });

        if (!response.ok) {
            throw new Error('Network response was not ok');
        }

        const json = await response.json();
        if (json && json.error) {
            throw new Error(json.error);
        }

        // Backend trả về schema có field "data"
        const data = json && json.data ? json.data : json;
        displayResults(data);
        showToast('Kiểm tra văn bản hoàn tất!', 'success');

    } catch (error) {
        console.error('Error:', error);
        const message = (error && error.message) ? error.message : 'Có lỗi xảy ra khi kiểm tra văn bản';
        showToast(message, 'error');
    } finally {
        hideLoading();
    }
}

function displayResults(data) {
    // Lấy số liệu tổng quan từ summary nếu có
    const totalWords = data.summary && typeof data.summary.totalWords === 'number' 
        ? data.summary.totalWords 
        : (data.totalWords || 0);
    const totalSentences = data.summary && typeof data.summary.totalSentences === 'number' 
        ? data.summary.totalSentences 
        : (data.totalSentences || 0);

    const spellingErrors = Array.isArray(data.spellingErrors) ? data.spellingErrors : [];

    console.log('📊 Dữ liệu nhận được từ backend:', data);
    console.log('🔍 Số từ sai phát hiện được:', spellingErrors.length);
    console.log('📝 Văn bản gốc:', data.originalText || data.text || '');

    // Update summary cards
    document.getElementById('totalWords').textContent = totalWords;
    document.getElementById('totalSentences').textContent = totalSentences;
    document.getElementById('spellingErrors').textContent = spellingErrors.length;

    // Display spelling errors
    if (spellingErrors.length > 0) {
        displaySpellingErrors(spellingErrors);
        spellingSection.style.display = 'block';
    } else {
        spellingSection.style.display = 'none';
    }
    
    // Display corrected text
    const originalText = data.originalText || data.text || '';
    console.log('🎯 Gọi displayCorrectedText với:', { originalText, spellingErrors });
    
    // Kiểm tra element trước khi gọi
    const correctedTextElement = document.getElementById('correctedText');
    console.log('🔍 Element correctedText trước khi gọi displayCorrectedText:', correctedTextElement);
    
    if (correctedTextElement) {
        displayCorrectedText(originalText, spellingErrors);
    } else {
        console.error('❌ Không thể hiển thị văn bản đã sửa vì không tìm thấy element!');
        // Thử tìm element bằng cách khác
        const allElements = document.querySelectorAll('*[id*="corrected"]');
        console.log('🔍 Tìm kiếm element có id chứa "corrected":', allElements);
    }
    
    // Show results section
    resultsSection.style.display = 'block';
}

function displaySpellingErrors(errors) {
    spellingList.innerHTML = '';
    
    errors.forEach(error => {
        const errorItem = document.createElement('div');
        errorItem.className = 'error-item';
        
        // Tạo phần gợi ý từ
        let suggestionsHtml = '';
        if (error.suggestions && error.suggestions.length > 0) {
            suggestionsHtml = `
                <div class="suggestions-section">
                    <div class="suggestions-label">
                        <i class="fas fa-lightbulb"></i>
                        <strong>Gợi ý sửa:</strong>
                    </div>
                    <div class="suggestions-list">
                        ${error.suggestions.map(suggestion => 
                            `<span class="suggestion-word" onclick="replaceWord('${error.word}', '${suggestion}')">${suggestion}</span>`
                        ).join('')}
                    </div>
                </div>
            `;
        }
        
        errorItem.innerHTML = `
            <div class="error-word">"${error.word}"</div>
            <div class="error-description">
                <strong>Lỗi chính tả:</strong> Từ này không có trong từ điển tiếng Việt
            </div>
            ${suggestionsHtml}
        `;
        
        spellingList.appendChild(errorItem);
    });
}



function displayCorrectedText(text, spellingErrors = []) {
    // Tạo HTML với các từ sai được highlight màu đỏ
    let highlightedText = text;
    
    console.log('🚀 displayCorrectedText được gọi với:', { text, spellingErrors });
    
    if (spellingErrors && spellingErrors.length > 0) {
        console.log('🔍 Bắt đầu highlight từ sai...');
        console.log('📝 Văn bản gốc:', text);
        console.log('❌ Danh sách từ sai:', spellingErrors);
        
        // Sắp xếp các từ sai theo vị trí trong văn bản (từ cuối lên đầu để tránh lỗi index)
        const sortedErrors = [...spellingErrors].sort((a, b) => {
            const posA = text.indexOf(a.word);
            const posB = text.indexOf(b.word);
            return posB - posA; // Sắp xếp từ cuối lên đầu
        });
        
        console.log('📊 Sắp xếp từ sai theo vị trí:', sortedErrors);
        
        // Highlight từng từ sai - sử dụng phương pháp thay thế từng từ một cách chính xác
        sortedErrors.forEach((error, index) => {
            const word = error.word;
            
            console.log(`🔍 Đang xử lý từ sai ${index + 1}: "${word}"`);
            
            // Tìm tất cả vị trí của từ này trong văn bản
            let searchText = highlightedText;
            let startPos = 0;
            let positions = [];
            
            while (true) {
                const pos = searchText.indexOf(word, startPos);
                if (pos === -1) break;
                
                // Kiểm tra xem có phải là từ riêng biệt không (có khoảng trắng hoặc dấu câu xung quanh)
                const beforeChar = pos > 0 ? searchText[pos - 1] : ' ';
                const afterChar = pos + word.length < searchText.length ? searchText[pos + word.length] : ' ';
                
                // Kiểm tra biên từ - từ phải được bao quanh bởi ký tự không phải chữ cái
                const isWordBoundary = (
                    (pos === 0 || /[\s\.,!?;:()[\]{}"'`~@#$%^&*+=|\\/<>]/.test(beforeChar)) && 
                    (pos + word.length === searchText.length || /[\s\.,!?;:()[\]{}"'`~@#$%^&*+=|\\/<>]/.test(afterChar))
                );
                
                if (isWordBoundary) {
                    positions.push(pos);
                }
                
                startPos = pos + 1;
            }
            
            console.log(`🎯 Tìm thấy từ "${word}" tại ${positions.length} vị trí:`, positions);
            
            // Thay thế từng từ một cách chính xác
            if (positions.length > 0) {
                // Thay thế từ cuối lên đầu để tránh lỗi index
                for (let i = positions.length - 1; i >= 0; i--) {
                    const pos = positions[i];
                    const before = highlightedText.substring(0, pos);
                    const after = highlightedText.substring(pos + word.length);
                    const replacement = `<span class="misspelled-word" title="Từ sai chính tả: ${word}">${word}</span>`;
                    
                    highlightedText = before + replacement + after;
                    console.log(`✅ Đã highlight từ "${word}" tại vị trí ${pos}`);
                }
            } else {
                console.log(`⚠️ Không tìm thấy từ "${word}" trong văn bản`);
            }
        });
        
        console.log('🎨 Văn bản sau khi highlight:', highlightedText);
    } else {
        console.log('✅ Không có từ sai nào được phát hiện');
    }
    
    // Kiểm tra xem có element để hiển thị không
    const correctedTextElement = document.getElementById('correctedText');
    if (correctedTextElement) {
        correctedTextElement.innerHTML = highlightedText;
        console.log('✅ Đã cập nhật correctedText element');
    } else {
        console.error('❌ Không tìm thấy correctedText element!');
        console.log('🔍 Tìm kiếm element với ID khác:');
        console.log('correctedText (global):', correctedText);
        console.log('getElementById correctedText:', document.getElementById('correctedText'));
        
        // Thử tìm element bằng cách khác
        const allDivs = document.querySelectorAll('div');
        console.log('🔍 Tất cả div elements:', allDivs);
        allDivs.forEach((div, index) => {
            if (div.id === 'correctedText') {
                console.log(`✅ Tìm thấy correctedText tại index ${index}:`, div);
            }
        });
    }
}

function clearAll() {
    textInput.value = '';
    resultsSection.style.display = 'none';
    removeFile();
    showToast('Đã xóa tất cả', 'info');
}

function loadSampleText() {
    const sampleText = `Hôm nay tôi đi học ở trường đại học. Thời tiết rất đẹp và mát mẻ.

Tôi gặp nhiều bạn bè và thầy cô giáo. Họ đều rất thân thiện và nhiệt tình giúp đỡ tôi trong việc học tập.

Buổi học hôm nay rất thú vị. Tôi học được nhiều kiến thức mới về công nghệ thông tin và lập trình máy tính.

Một số từ sai để test: capppuchino, ngatngat, tuấntuấn, tinh tinh, đôngđông, giảnggiảng, lanlanlan.`;
    
    textInput.value = sampleText;
    showToast('Đã tải văn bản mẫu', 'info');
    
    // Tự động test highlight
    setTimeout(() => {
        console.log('🧪 Tự động test highlight với văn bản mẫu...');
        const testErrors = [
            { word: 'capppuchino', suggestions: ['cappuccino'] },
            { word: 'ngatngat', suggestions: ['ngắt', 'ngạt'] },
            { word: 'tuấntuấn', suggestions: ['tuấn', 'tuần'] },
            { word: 'tinh tinh', suggestions: ['tinh', 'tình'] },
            { word: 'đôngđông', suggestions: ['đông', 'đồng'] },
            { word: 'giảnggiảng', suggestions: ['giảng', 'giang'] },
            { word: 'lanlanlan', suggestions: ['lan', 'làn'] }
        ];
        
        // Test trực tiếp với element
        const correctedTextElement = document.getElementById('correctedText');
        if (correctedTextElement) {
            console.log('✅ Tìm thấy correctedText element, bắt đầu test highlight');
            displayCorrectedText(sampleText, testErrors);
            console.log('🧪 Test highlight hoàn tất');
        } else {
            console.error('❌ Không tìm thấy correctedText element để test!');
            console.log('🔍 Tìm kiếm element với ID khác:');
            console.log('correctedText (global):', correctedText);
            console.log('getElementById correctedText:', document.getElementById('correctedText'));
        }
    }, 1000);
}

function showLoading() {
    loadingSection.style.display = 'block';
    resultsSection.style.display = 'none';
}

function hideLoading() {
    loadingSection.style.display = 'none';
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = document.createElement('i');
    icon.className = getToastIcon(type);
    
    const text = document.createElement('span');
    text.textContent = message;
    
    toast.appendChild(icon);
    toast.appendChild(text);
    
    toastContainer.appendChild(toast);
    
    // Auto remove after 5 seconds
    setTimeout(() => {
        toast.remove();
    }, 5000);
}

function getToastIcon(type) {
    switch (type) {
        case 'success': return 'fas fa-check-circle';
        case 'error': return 'fas fa-exclamation-circle';
        case 'info': return 'fas fa-info-circle';
        default: return 'fas fa-info-circle';
    }
}

function replaceWord(oldWord, newWord) {
    // Thay thế từ cũ bằng từ mới trong text input
    const textArea = document.getElementById('textInput');
    const text = textArea.value;
    
    try {
        // Escape các ký tự đặc biệt trong regex để tránh lỗi
        const escapedOldWord = oldWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`\\b${escapedOldWord}\\b`, 'gi');
        
        if (regex.test(text)) {
            const newText = text.replace(regex, newWord);
            textArea.value = newText;
            
            // Hiển thị thông báo
            showToast(`Đã thay thế "${oldWord}" bằng "${newWord}"`, 'success');
            
            // Tự động kiểm tra lại văn bản sau khi thay thế
            setTimeout(() => {
                checkText();
            }, 1000);
        } else {
            showToast(`Không tìm thấy từ "${oldWord}" trong văn bản`, 'error');
        }
    } catch (error) {
        console.error('Lỗi khi thay thế từ:', error);
        showToast('Có lỗi xảy ra khi thay thế từ', 'error');
    }
} 