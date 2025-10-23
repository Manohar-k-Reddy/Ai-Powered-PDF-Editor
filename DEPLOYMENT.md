# ScanScribe Deployment Guide

## Production Deployment

### Prerequisites

- Python 3.10 or higher
- Node.js 18 or higher
- Web server (nginx, Apache, or similar)
- Sufficient disk space for temporary file storage

### Backend Deployment

#### 1. Build the Backend

On your development machine:
```bash
cd backend
build.bat
```

This creates a `backend/dist/` directory with all necessary files.

#### 2. Transfer to Production Server

Copy the `backend/dist/` directory to your production server:
```bash
scp -r backend/dist/ user@server:/opt/scanscribe/backend/
```

#### 3. Configure Environment

On the production server:
```bash
cd /opt/scanscribe/backend
cp .env.example .env
nano .env
```

Update the following critical settings:
- `HOST`: Set to `0.0.0.0` or specific IP
- `PORT`: Set to desired port (default: 8000)
- `CORS_ORIGINS`: Set to your frontend domain(s)
- `TEMP_DIR`: Set to a directory with sufficient space
- `LOG_LEVEL`: Set to `WARNING` or `ERROR` for production

#### 4. Install Dependencies

```bash
python -m venv venv
source venv/bin/activate  # Linux/Mac
# or
venv\Scripts\activate  # Windows

pip install -r requirements.txt
```

#### 5. Download AI Model

Place the LaMa ONNX model in the configured location:
```bash
mkdir -p models
# Download or copy lama_model.onnx to models/
```

#### 6. Start the Backend

Using the startup script:
```bash
python start.py --prod
```

Or using systemd (recommended for Linux):

Create `/etc/systemd/system/scanscribe-backend.service`:
```ini
[Unit]
Description=ScanScribe Backend API
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/scanscribe/backend
Environment="PATH=/opt/scanscribe/backend/venv/bin"
ExecStart=/opt/scanscribe/backend/venv/bin/python start.py --prod
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable scanscribe-backend
sudo systemctl start scanscribe-backend
sudo systemctl status scanscribe-backend
```

### Frontend Deployment

#### 1. Build the Frontend

On your development machine:
```bash
cd frontend
build.bat
```

This creates a `frontend/dist/` directory with optimized static files.

#### 2. Configure Environment (Optional)

If you need to override default settings, create a `.env.production` file before building:
```bash
cd frontend
cp .env.example .env.production
nano .env.production
```

Update `VITE_API_BASE_URL` to point to your production backend.

#### 3. Transfer to Production Server

Copy the `frontend/dist/` directory to your web server:
```bash
scp -r frontend/dist/ user@server:/var/www/scanscribe/
```

#### 4. Configure Web Server

**Nginx Configuration:**

Create `/etc/nginx/sites-available/scanscribe`:
```nginx
server {
    listen 80;
    server_name scanscribe.example.com;

    root /var/www/scanscribe;
    index index.html;

    # Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;

    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # SPA routing - serve index.html for all routes
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API requests to backend
    location /api/ {
        proxy_pass http://localhost:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Increase timeouts for AI processing
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

Enable the site:
```bash
sudo ln -s /etc/nginx/sites-available/scanscribe /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

**Apache Configuration:**

Create `/etc/apache2/sites-available/scanscribe.conf`:
```apache
<VirtualHost *:80>
    ServerName scanscribe.example.com
    DocumentRoot /var/www/scanscribe

    <Directory /var/www/scanscribe>
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted

        # SPA routing
        RewriteEngine On
        RewriteBase /
        RewriteRule ^index\.html$ - [L]
        RewriteCond %{REQUEST_FILENAME} !-f
        RewriteCond %{REQUEST_FILENAME} !-d
        RewriteRule . /index.html [L]
    </Directory>

    # Proxy API requests to backend
    ProxyPreserveHost On
    ProxyPass /api/ http://localhost:8000/api/
    ProxyPassReverse /api/ http://localhost:8000/api/

    # Enable compression
    <IfModule mod_deflate.c>
        AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css text/javascript application/javascript application/json
    </IfModule>

    # Cache static assets
    <IfModule mod_expires.c>
        ExpiresActive On
        ExpiresByType image/jpg "access plus 1 year"
        ExpiresByType image/jpeg "access plus 1 year"
        ExpiresByType image/gif "access plus 1 year"
        ExpiresByType image/png "access plus 1 year"
        ExpiresByType text/css "access plus 1 month"
        ExpiresByType application/javascript "access plus 1 month"
    </IfModule>
</VirtualHost>
```

Enable required modules and site:
```bash
sudo a2enmod rewrite proxy proxy_http expires deflate
sudo a2ensite scanscribe
sudo apache2ctl configtest
sudo systemctl reload apache2
```

### SSL/TLS Configuration (Recommended)

Use Let's Encrypt for free SSL certificates:

```bash
sudo apt install certbot python3-certbot-nginx  # For Nginx
# or
sudo apt install certbot python3-certbot-apache  # For Apache

sudo certbot --nginx -d scanscribe.example.com  # For Nginx
# or
sudo certbot --apache -d scanscribe.example.com  # For Apache
```

### Monitoring and Maintenance

#### Log Files

Backend logs:
```bash
# If using systemd
sudo journalctl -u scanscribe-backend -f

# Or check application logs
tail -f /opt/scanscribe/backend/logs/app.log
```

Web server logs:
```bash
# Nginx
tail -f /var/log/nginx/access.log
tail -f /var/log/nginx/error.log

# Apache
tail -f /var/log/apache2/access.log
tail -f /var/log/apache2/error.log
```

#### Disk Space Monitoring

Monitor the temporary file directory:
```bash
du -sh /opt/scanscribe/backend/tmp/scanscribe/
```

Set up a cron job to alert on high disk usage:
```bash
crontab -e
```

Add:
```
0 * * * * /usr/local/bin/check_disk_space.sh
```

#### Health Checks

Create a monitoring script to check if services are running:
```bash
#!/bin/bash
# /usr/local/bin/check_scanscribe.sh

# Check backend
if ! curl -f http://localhost:8000/docs > /dev/null 2>&1; then
    echo "Backend is down!"
    systemctl restart scanscribe-backend
fi

# Check frontend
if ! curl -f http://localhost/ > /dev/null 2>&1; then
    echo "Frontend is down!"
    systemctl restart nginx
fi
```

Add to crontab:
```
*/5 * * * * /usr/local/bin/check_scanscribe.sh
```

### Backup Strategy

#### Database/Files Backup

Since ScanScribe uses temporary file storage, regular backups are not critical. However, you should backup:

1. Configuration files (`.env`)
2. AI model files
3. Application logs (for audit purposes)

Example backup script:
```bash
#!/bin/bash
# /usr/local/bin/backup_scanscribe.sh

BACKUP_DIR="/backups/scanscribe"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# Backup configuration
cp /opt/scanscribe/backend/.env $BACKUP_DIR/backend_env_$DATE

# Backup logs
tar -czf $BACKUP_DIR/logs_$DATE.tar.gz /opt/scanscribe/backend/logs/

# Remove backups older than 30 days
find $BACKUP_DIR -type f -mtime +30 -delete
```

### Performance Tuning

#### Backend

1. **Worker Processes**: Adjust workers in `start.py` based on CPU cores
   ```python
   workers = (cpu_count * 2) + 1
   ```

2. **Session Cleanup**: Adjust cleanup interval based on load
   ```
   SESSION_CLEANUP_INTERVAL_MINUTES=10  # Increase for high load
   ```

3. **File Size Limits**: Adjust based on available resources
   ```
   MAX_FILE_SIZE_MB=20  # Increase if needed
   ```

#### Frontend

1. **CDN**: Serve static assets from a CDN
2. **Compression**: Ensure gzip/brotli compression is enabled
3. **Caching**: Set appropriate cache headers for static assets

#### AI Model

1. **CPU Optimization**: Ensure ONNX Runtime is using optimized CPU execution
2. **Model Quantization**: Consider using quantized model for faster inference
3. **Request Queuing**: Implement queue to prevent overload

### Scaling

#### Horizontal Scaling

1. **Load Balancer**: Use nginx or HAProxy to distribute traffic
2. **Shared Storage**: Use NFS or S3 for temporary file storage
3. **Session Affinity**: Configure sticky sessions if needed

#### Vertical Scaling

1. **CPU**: More cores improve AI inference performance
2. **RAM**: Ensure sufficient memory for model loading
3. **Disk**: Fast SSD improves file I/O performance

### Troubleshooting

#### Backend Issues

**Service won't start:**
- Check logs: `journalctl -u scanscribe-backend -n 50`
- Verify Python version: `python --version`
- Check dependencies: `pip list`
- Verify .env configuration

**High memory usage:**
- Check for memory leaks in logs
- Restart service: `systemctl restart scanscribe-backend`
- Reduce worker count in production config

**Slow AI processing:**
- Check CPU usage: `top`
- Verify model file integrity
- Consider using GPU-enabled ONNX Runtime

#### Frontend Issues

**404 errors on refresh:**
- Verify SPA routing configuration in web server
- Check nginx/apache configuration

**API connection errors:**
- Verify CORS configuration in backend
- Check proxy configuration in web server
- Verify backend is running: `curl http://localhost:8000/docs`

**Slow page loads:**
- Enable compression in web server
- Verify CDN configuration
- Check browser console for errors

### Security Checklist

- [ ] SSL/TLS enabled (HTTPS)
- [ ] CORS properly configured
- [ ] File upload validation enabled
- [ ] Rate limiting configured
- [ ] Firewall rules in place
- [ ] Regular security updates applied
- [ ] Logs monitored for suspicious activity
- [ ] Temporary files cleaned up regularly
- [ ] No sensitive data in logs
- [ ] Environment variables secured

### Update Procedure

1. **Backup current deployment**
2. **Build new version** on development machine
3. **Test in staging environment**
4. **Stop production services**
5. **Deploy new files**
6. **Update dependencies** if needed
7. **Start services**
8. **Verify functionality**
9. **Monitor logs** for errors

### Rollback Procedure

If deployment fails:

1. **Stop services**
2. **Restore previous version** from backup
3. **Restart services**
4. **Verify functionality**
5. **Investigate failure** in logs
