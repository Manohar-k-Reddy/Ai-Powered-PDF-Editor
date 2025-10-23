import fitz

# Create a simple test PDF
doc = fitz.open()
page = doc.new_page(width=595, height=842)  # A4 size
page.insert_text((100, 100), "Test PDF Document", fontsize=20)
page.insert_text((100, 150), "This is a test file for upload validation.", fontsize=12)
doc.save("test.pdf")
doc.close()
print("Test PDF created successfully")
