# ========================================================
# BlockOut JS - Makefile
# ========================================================

PORT ?= 8080

.PHONY: all serve check help

all: help

help:
	@echo "BlockOut JS - Available targets:"
	@echo "  make serve [PORT=8080]  - Start local HTTP server using PHP"
	@echo "  make check              - Check syntax of all JavaScript source files"

serve:
	@echo "Starting BlockOut JS on http://localhost:$(PORT) ..."
	@php -S localhost:$(PORT)

check:
	@echo "Checking JavaScript syntax..."
	@node --check js/*.js
	@echo "All JavaScript files passed syntax check."
