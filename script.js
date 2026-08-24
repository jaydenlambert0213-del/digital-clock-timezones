class Clock {
    constructor(timezone, use24Hour = true) {
        this.timezone = timezone;
        this.use24Hour = use24Hour;
        this.element = null;
    }

    updateTime() {
        const now = new Date();
        const options = {
            timeZone: this.timezone,
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: !this.use24Hour
        };

        const formatter = new Intl.DateTimeFormat('en-US', options);
        const parts = formatter.formatToParts(now);
        
        const time = {
            hour: parts.find(p => p.type === 'hour').value,
            minute: parts.find(p => p.type === 'minute').value,
            second: parts.find(p => p.type === 'second').value,
            dayPeriod: parts.find(p => p.type === 'dayPeriod')?.value || ''
        };

        const date = {
            year: parts.find(p => p.type === 'year').value,
            month: parts.find(p => p.type === 'month').value,
            day: parts.find(p => p.type === 'day').value
        };

        return { time, date };
    }

    getDayOfWeek() {
        const now = new Date();
        const options = {
            timeZone: this.timezone,
            weekday: 'long'
        };
        
        const formatter = new Intl.DateTimeFormat('en-US', options);
        return formatter.format(now);
    }

    getUTCOffset() {
        const now = new Date();
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: this.timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });

        const parts = formatter.formatToParts(now);
        const tzTime = new Date(
            parts.find(p => p.type === 'year').value + '-' +
            parts.find(p => p.type === 'month').value + '-' +
            parts.find(p => p.type === 'day').value + 'T' +
            parts.find(p => p.type === 'hour').value + ':' +
            parts.find(p => p.type === 'minute').value + ':' +
            parts.find(p => p.type === 'second').value + 'Z'
        );

        const offset = now - tzTime;
        const hours = Math.floor(offset / 3600000);
        const minutes = Math.floor((Math.abs(offset) % 3600000) / 60000);
        
        const sign = hours >= 0 ? '+' : '-';
        return `UTC ${sign}${Math.abs(hours)}:${String(minutes).padStart(2, '0')}`;
    }
}

class ClockManager {
    constructor() {
        this.clocks = [];
        this.use24Hour = true;
        this.allTimezones = Intl.supportedValuesOf('timeZone');
        this.container = document.getElementById('clocksContainer');
        this.timezoneInput = document.getElementById('timezoneInput');
        this.addBtn = document.getElementById('addBtn');
        this.resetBtn = document.getElementById('resetBtn');
        this.toggleFormatBtn = document.getElementById('toggleFormatBtn');
        this.searchInput = document.getElementById('tzSearch');
        this.tagsContainer = document.getElementById('timezoneTagsContainer');

        this.defaultTimezones = [
            'America/New_York',
            'Europe/London',
            'Asia/Tokyo',
            'Australia/Sydney',
            'Asia/Dubai',
            'America/Los_Angeles'
        ];

        this.setupEventListeners();
        this.loadFromLocalStorage();
        this.initializeClocks();
        this.populateTimezoneTags();
        this.startClockUpdates();
    }

    setupEventListeners() {
        this.addBtn.addEventListener('click', () => this.addTimezone());
        this.resetBtn.addEventListener('click', () => this.resetToDefault());
        this.toggleFormatBtn.addEventListener('click', () => this.toggleTimeFormat());
        this.timezoneInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.addTimezone();
        });
        this.searchInput.addEventListener('input', (e) => this.filterTimezones(e.target.value));
    }

    initializeClocks() {
        const savedTimezones = localStorage.getItem('selectedTimezones');
        const timezones = savedTimezones ? JSON.parse(savedTimezones) : this.defaultTimezones;
        
        this.clocks = [];
        this.container.innerHTML = '';
        
        timezones.forEach(tz => {
            if (this.allTimezones.includes(tz)) {
                this.addClockCard(tz);
            }
        });
    }

    addTimezone() {
        const timezone = this.timezoneInput.value.trim();
        
        if (!timezone) {
            this.showMessage('Please enter a timezone', 'error');
            return;
        }

        if (!this.allTimezones.includes(timezone)) {
            this.showMessage(`Invalid timezone: ${timezone}`, 'error');
            return;
        }

        if (this.clocks.some(c => c.clock.timezone === timezone)) {
            this.showMessage(`Timezone ${timezone} is already added`, 'error');
            return;
        }

        this.addClockCard(timezone);
        this.timezoneInput.value = '';
        this.saveToLocalStorage();
        this.showMessage(`Added ${timezone}`, 'success');
    }

    addClockCard(timezone) {
        const clock = new Clock(timezone, this.use24Hour);
        const card = document.createElement('div');
        card.className = 'clock-card';
        card.innerHTML = `
            <div class="clock-header">
                <h2>${timezone.replace(/_/g, ' ')}</h2>
                <p id="offset-${timezone}" class="offset"></p>
            </div>
            <div class="clock-display">
                <div class="time" id="time-${timezone}">--:--:--</div>
                <div class="date" id="date-${timezone}">-- -- --</div>
                <div class="day" id="day-${timezone}">--</div>
            </div>
            <div class="analog-clock" id="analog-${timezone}">
                <div class="hand hour" id="hour-${timezone}"></div>
                <div class="hand minute" id="minute-${timezone}"></div>
                <div class="hand second" id="second-${timezone}"></div>
            </div>
            <div class="clock-footer">
                <span class="offset" id="offset-text-${timezone}"></span>
                <button class="remove-btn" onclick="clockManager.removeClock('${timezone}')">Remove</button>
            </div>
        `;

        this.container.appendChild(card);
        this.clocks.push({ clock, timezone });
        this.updateClockDisplay(timezone);
    }

    removeClock(timezone) {
        this.clocks = this.clocks.filter(c => c.timezone !== timezone);
        const card = document.querySelector(`#time-${timezone}`)?.closest('.clock-card');
        if (card) card.remove();
        this.saveToLocalStorage();
        this.showMessage(`Removed ${timezone}`, 'success');
    }

    updateClockDisplay(timezone) {
        const clockObj = this.clocks.find(c => c.timezone === timezone);
        if (!clockObj) return;

        const { time, date } = clockObj.clock.updateTime();
        const dayOfWeek = clockObj.clock.getDayOfWeek();
        const offset = clockObj.clock.getUTCOffset();

        const timeDisplay = `${time.hour}:${time.minute}:${time.second}${time.dayPeriod ? ' ' + time.dayPeriod : ''}`;
        const dateDisplay = `${date.month} ${date.day}, ${date.year}`;

        document.getElementById(`time-${timezone}`).textContent = timeDisplay;
        document.getElementById(`date-${timezone}`).textContent = dateDisplay;
        document.getElementById(`day-${timezone}`).textContent = dayOfWeek;
        document.getElementById(`offset-${timezone}`).textContent = offset;
        document.getElementById(`offset-text-${timezone}`).textContent = offset;

        this.updateAnalogClock(timezone, time);
    }

    updateAnalogClock(timezone, time) {
        const hour = parseInt(time.hour) % 12;
        const minute = parseInt(time.minute);
        const second = parseInt(time.second);

        const hourDeg = (hour * 30) + (minute * 0.5);
        const minuteDeg = (minute * 6) + (second * 0.1);
        const secondDeg = second * 6;

        document.getElementById(`hour-${timezone}`).style.transform = `rotate(${hourDeg}deg)`;
        document.getElementById(`minute-${timezone}`).style.transform = `rotate(${minuteDeg}deg)`;
        document.getElementById(`second-${timezone}`).style.transform = `rotate(${secondDeg}deg)`;
    }

    updateAllClocks() {
        this.clocks.forEach(({ timezone }) => {
            this.updateClockDisplay(timezone);
        });
    }

    startClockUpdates() {
        this.updateAllClocks();
        setInterval(() => this.updateAllClocks(), 1000);
    }

    toggleTimeFormat() {
        this.use24Hour = !this.use24Hour;
        this.clocks.forEach(c => c.clock.use24Hour = this.use24Hour);
        this.updateAllClocks();
        localStorage.setItem('use24Hour', JSON.stringify(this.use24Hour));
        this.showMessage(`Switched to ${this.use24Hour ? '24' : '12'}-hour format`, 'success');
    }

    resetToDefault() {
        this.clocks = [];
        this.container.innerHTML = '';
        this.defaultTimezones.forEach(tz => this.addClockCard(tz));
        this.saveToLocalStorage();
        this.showMessage('Reset to default timezones', 'success');
    }

    saveToLocalStorage() {
        const timezones = this.clocks.map(c => c.timezone);
        localStorage.setItem('selectedTimezones', JSON.stringify(timezones));
    }

    loadFromLocalStorage() {
        const saved24Hour = localStorage.getItem('use24Hour');
        if (saved24Hour) this.use24Hour = JSON.parse(saved24Hour);
    }

    populateTimezoneTags() {
        this.allTimezones.forEach(tz => {
            const tag = document.createElement('span');
            tag.className = 'timezone-tag';
            tag.textContent = tz.replace(/_/g, ' ');
            tag.dataset.timezone = tz;
            tag.addEventListener('click', () => {
                this.timezoneInput.value = tz;
                this.addTimezone();
            });
            this.tagsContainer.appendChild(tag);
        });
        this.updateTimezoneCount();
    }

    updateTimezoneCount() {
        document.getElementById('timezoneCount').textContent = `Loaded: ${this.allTimezones.length} timezones`;
    }

    filterTimezones(searchTerm) {
        const tags = document.querySelectorAll('.timezone-tag');
        const lowerSearch = searchTerm.toLowerCase();
        
        tags.forEach(tag => {
            const matches = tag.textContent.toLowerCase().includes(lowerSearch);
            tag.style.display = matches ? '' : 'none';
        });
    }

    showMessage(message, type) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `${type}-message`;
        messageDiv.textContent = message;
        this.container.insertAdjacentElement('beforebegin', messageDiv);
        
        setTimeout(() => messageDiv.remove(), 3000);
    }
}

// Initialize on page load
let clockManager;
document.addEventListener('DOMContentLoaded', () => {
    clockManager = new ClockManager();
});
